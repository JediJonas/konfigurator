import { expect, test } from '@playwright/test';
import { waitForViewToSettle } from './viewPixels';
import { openWall } from './panelSections';

test('visar var man är och går tillbaka med brödsmulan', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const breadcrumb = page.getByRole('navigation', { name: 'Du är här' });
  await openWall(page, 'Vägg 2');
  await expect(breadcrumb).toHaveText(/Hus.*Sektion 1.*Vägg 2/);
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Vägg 2');
  await breadcrumb.getByRole('button', { name: 'Gå till sektion 1' }).click();
  await expect(page.getByRole('button', { name: 'Vägg 2', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Sektion 1');
  await breadcrumb.getByRole('button', { name: 'Gå till hus' }).click();
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toHaveAttribute('aria-expanded', 'false');
});

test('väljer Hus när man trycker utanför huset i 3D-vyn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const breadcrumb = page.getByRole('navigation', { name: 'Du är här' });
  const section = page.getByRole('button', { name: 'Sektion 1', exact: true });
  await section.click();
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Sektion 1');
  await expect(page.getByRole('button', { name: 'Kopiera' })).toBeVisible();
  await waitForViewToSettle(page);
  // Uppe till vänster i 3D-vyn står bara bakgrunden.
  await page.mouse.click(80, 160);
  await expect(section).toHaveAttribute('aria-expanded', 'false');
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Hus');
  await expect(page.getByRole('button', { name: 'Kopiera' })).toHaveCount(0);
});

test('väljer en öppen rubrik med första trycket och fäller ihop den med nästa', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const current = page.getByRole('navigation', { name: 'Du är här' }).locator('[aria-current="location"]');
  const section = page.getByRole('button', { name: 'Sektion 1', exact: true });
  const wall = page.getByRole('button', { name: 'Vägg 2', exact: true });
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  await expect(current).toHaveText('Fönster 1');
  // Står man på fönstret väljer ett tryck på väggen väggen.
  await wall.click();
  await expect(current).toHaveText('Vägg 2');
  await expect(wall).toHaveAttribute('aria-expanded', 'true');
  // Står man på väggen väljer ett tryck på sektionen sektionen, och nästa fäller ihop den (ägarens önskan).
  await section.click();
  await expect(current).toHaveText('Sektion 1');
  await expect(section).toHaveAttribute('aria-expanded', 'true');
  await expect(wall).toHaveAttribute('aria-expanded', 'false');
  await section.click();
  await expect(section).toHaveAttribute('aria-expanded', 'false');
});

test('lägger till ett fönster med snabbvalen i 3D-vyn och tar bort det igen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  const wallActions = page.getByRole('toolbar', { name: 'Snabbval för vägg 2' });
  await expect(page.locator('.panel-content [data-current]')).toContainText('Vägg 2');
  await wallActions.getByRole('button', { name: 'Fönster' }).click();
  await expect(page.getByRole('button', { name: 'Fönster 1', exact: true })).toHaveAttribute('aria-expanded', 'true');
  // Det man står på i panelen har en gul ram.
  await expect(page.locator('.panel-content [data-current]')).toHaveAttribute('data-instance-id', 'S1:F1');
  const windowActions = page.getByRole('toolbar', { name: 'Snabbval för fönster 1' });
  await windowActions.getByRole('button', { name: 'Ta bort', exact: true }).click();
  await windowActions.getByRole('button', { name: 'Ja, ta bort', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fönster 1', exact: true })).toHaveCount(0);
  // Ett takfall heter Tak sida 1, Tak sida 2 … i snabbvalen och brödsmulan.
  await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  await page.getByRole('button', { name: 'Tak', exact: true }).click();
  const roofActions = page.getByRole('toolbar', { name: 'Snabbval för tak sida 1' });
  await expect(roofActions.locator('.quick-actions-name')).toHaveText('Tak sida 1');
  await expect(page.locator('.breadcrumb [aria-current="location"]')).toHaveText('Tak sida 1');
});

test('visar ritningens sidor under fliken Ritning och går tillbaka till Bygg', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Ritning' }).click();
  await expect(page.getByRole('tab', { name: 'Ritning' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  await expect(page.getByText(/^\d+ sidor · \d+ delar$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Byggordning' })).toBeVisible();
  // Ingen rubrik eller hjälptext för sidorna, och pappersformatet och receptet står underst i panelen.
  await expect(page.getByRole('heading', { name: 'Ritning i skala 1:1' })).toHaveCount(0);
  await expect(page.locator('.drawing-summary > :nth-last-child(2)')).toContainText('Pappersformat');
  await expect(page.locator('.drawing-summary > :last-child')).toContainText('Ta med recept');
  await expect(page.getByRole('button', { name: 'Ladda ner ritning (PDF)' })).toBeEnabled();
  // En sida öppnas större i en modal, och man stegar med knapparna eller piltangenterna.
  await page.getByRole('button', { name: /^Sida 1 av \d+$/ }).click();
  const viewer = page.getByRole('dialog', { name: /^Sida 1 av \d+$/ });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Föregående' })).toBeDisabled();
  // Krysset står inte markerat; fokus ligger på modalen så att piltangenterna stegar.
  await expect(viewer.getByRole('button', { name: 'Stäng' })).not.toBeFocused();
  await expect(viewer).toBeFocused();
  // Sidan fyller modalens bredd och rullas i höjdled med piltangenterna.
  const frame = viewer.locator('.page-viewer-frame');
  const frameBox = await frame.boundingBox();
  const imageBox = await viewer.locator('.page-viewer-image').boundingBox();
  expect(Math.abs((imageBox?.width ?? 0) - (frameBox?.width ?? 0))).toBeLessThan(20);
  expect(imageBox?.height ?? 0).toBeGreaterThan(frameBox?.height ?? 0);
  await page.keyboard.press('PageDown');
  await expect.poll(() => frame.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('Home');
  await expect.poll(() => frame.evaluate((element) => element.scrollTop)).toBe(0);
  // Föregående och Nästa står mitt på höjden.
  const stageBox = await viewer.locator('.page-viewer-stage').boundingBox();
  const nextBox = await viewer.getByRole('button', { name: 'Nästa' }).boundingBox();
  expect(Math.abs((nextBox?.y ?? 0) + (nextBox?.height ?? 0) / 2 - ((stageBox?.y ?? 0) + (stageBox?.height ?? 0) / 2))).toBeLessThan(2);
  await viewer.getByRole('button', { name: 'Nästa' }).click();
  await expect(page.getByRole('dialog', { name: /^Sida 2 av \d+$/ })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  // Ett dubbelklick på pilen markerar inget.
  await page.getByRole('button', { name: 'Nästa' }).dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
  // Fokus står kvar på modalen, så att piltangenterna fortsätter att stega.
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Bygg' }).click();
  await expect(page.getByRole('img', { name: /^Sida 1 av/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toBeVisible();
});

test('bläddrar ritningens sidor med svep i mobilen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('tab', { name: 'Ritning' }).click();
  await page.getByRole('button', { name: /^Sida 1 av \d+$/ }).click();
  const stage = page.locator('.page-viewer-stage');
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  const middleY = (box?.y ?? 0) + (box?.height ?? 0) / 2;
  const swipe = (fromX: number, toX: number, toY = middleY) =>
    stage.evaluate(
      (element, { fromX, toX, middleY, toY }) => {
        const init = { pointerType: 'touch', isPrimary: true, pointerId: 1, bubbles: true };
        element.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: fromX, clientY: middleY }));
        element.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: toX, clientY: toY }));
      },
      { fromX, toX, middleY, toY },
    );
  // Åt vänster: nästa sida. Åt höger: föregående. Ett lodrätt drag bläddrar inte.
  await swipe(300, 100);
  await expect(page.getByRole('dialog', { name: /^Sida 2 av \d+$/ })).toBeVisible();
  await swipe(100, 300);
  await expect(page.getByRole('dialog', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  await swipe(200, 140, middleY + 200);
  await expect(page.getByRole('dialog', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  // Före första sidan finns inget att bläddra till.
  await swipe(100, 300);
  await expect(page.getByRole('dialog', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  // Modalen tar hela skärmen.
  const dialogBox = await page.getByRole('dialog').boundingBox();
  expect(dialogBox).toMatchObject({ x: 0, y: 0, width: 390, height: 700 });
  // Två fingrar som går isär zoomar sidan, och då bläddrar ett drag i sidled inte.
  const frame = page.locator('.page-viewer-frame');
  const image = page.locator('.page-viewer-image');
  const frameWidth = (await frame.boundingBox())?.width ?? 0;
  await frame.evaluate((element, middleY) => {
    const touchAt = (identifier: number, x: number) => new Touch({ identifier, target: element, clientX: x, clientY: middleY });
    const send = (type: string, left: number, right: number) => {
      const touches = [touchAt(1, left), touchAt(2, right)];
      element.dispatchEvent(new TouchEvent(type, { touches, targetTouches: touches, changedTouches: touches, bubbles: true, cancelable: true }));
    };
    send('touchstart', 150, 250);
    send('touchmove', 100, 300);
    element.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
  }, middleY);
  await expect.poll(async () => ((await image.boundingBox())?.width ?? 0) / frameWidth).toBeGreaterThan(1.8);
  await swipe(300, 100);
  await expect(page.getByRole('dialog', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  // En ny sida börjar ozoomad.
  await page.getByRole('button', { name: 'Nästa' }).click();
  await expect(page.getByRole('dialog', { name: /^Sida 2 av \d+$/ })).toBeVisible();
  await expect.poll(async () => ((await image.boundingBox())?.width ?? 0) / frameWidth).toBeLessThan(1.1);
  await context.close();
});

test('har Mina hus och Dela länk uppe till höger, Ångra och Gör om vid Centrera, och en meny i mobilen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('/');
  const toolbar = page.locator('.toolbar');
  for (const name of ['Mina hus', 'Dela länk', 'Inställningar']) await expect(toolbar.getByRole('button', { name, exact: true })).toBeVisible();
  const desktopTabs = await page.getByRole('tablist', { name: 'Läge' }).boundingBox();
  expect(Math.abs((desktopTabs?.x ?? 0) + (desktopTabs?.width ?? 0) / 2 - 1280 / 2)).toBeLessThan(2);
  const viewActions = page.locator('.view-actions');
  for (const name of ['Ångra', 'Gör om', 'Centrera']) await expect(viewActions.getByRole('button', { name, exact: true })).toBeVisible();
  // Med namn på dator.
  await expect(viewActions.getByRole('button', { name: 'Centrera', exact: true })).toHaveText('Centrera');
  const savedHouses = toolbar.getByRole('button', { name: 'Mina hus', exact: true });
  await savedHouses.click();
  await expect(page.getByRole('region', { name: 'Mina hus' }).getByLabel('Namn', { exact: true })).toBeVisible();
  // Esc stänger rutan och lämnar fokus på knappen.
  await page.keyboard.press('Escape');
  await expect(savedHouses).toHaveAttribute('aria-expanded', 'false');
  await expect(savedHouses).toBeFocused();
  await toolbar.getByRole('button', { name: 'Dela länk', exact: true }).click();
  await expect(page.getByText('Länken är kopierad.')).toBeVisible();
  // Länkens fält ryms i rutan utan rullningslist i sidled.
  const sharePopover = page.getByRole('region', { name: 'Dela länk' });
  expect(await sharePopover.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  // Ett tryck utanför stänger rutan.
  await page.locator('.toolbar-title').click();
  await expect(page.getByText('Länken är kopierad.')).toHaveCount(0);
  await context.close();

  const phone = await browser.newPage({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  await phone.goto('/');
  const phoneToolbar = phone.locator('.toolbar');
  await expect(phoneToolbar.getByRole('button', { name: 'Mina hus', exact: true })).toBeHidden();
  // Bygg och Ritning står till höger, bredvid menyknappen (ägarens val).
  const tabs = await phone.getByRole('tablist', { name: 'Läge' }).boundingBox();
  const menuButton = await phoneToolbar.getByRole('button', { name: 'Mer', exact: true }).boundingBox();
  expect((menuButton?.x ?? 0) - ((tabs?.x ?? 0) + (tabs?.width ?? 0))).toBeLessThan(12);
  // Flikarna syns mot verktygsfältet: spåret har en annan färg än fältet, och den valda fliken en egen och fet text.
  const toolbarColor = await phoneToolbar.evaluate((element) => getComputedStyle(element).backgroundColor);
  const trackColor = await phone.getByRole('tablist', { name: 'Läge' }).evaluate((element) => getComputedStyle(element).backgroundColor);
  const selectedTab = phone.getByRole('tab', { name: 'Bygg' });
  expect(trackColor).not.toBe(toolbarColor);
  await expect(selectedTab).not.toHaveCSS('background-color', trackColor);
  await expect(selectedTab).toHaveCSS('font-weight', '600');
  // Vyns knappar har kvar sin text och står på en rad (ägarens val).
  const phoneActions = phone.locator('.view-actions');
  const tops: number[] = [];
  for (const name of ['Ångra', 'Gör om', 'Centrera']) {
    const button = phoneActions.getByRole('button', { name, exact: true });
    await expect(button.locator('.view-button-label')).toBeVisible();
    tops.push((await button.boundingBox())?.y ?? -1);
  }
  expect(new Set(tops).size).toBe(1);
  await phoneToolbar.getByRole('button', { name: 'Mer', exact: true }).click();
  const menu = phone.getByRole('region', { name: 'Mer' });
  await expect(menu.getByRole('button', { name: 'Dela länk', exact: true })).toBeVisible();
  await expect(menu.getByRole('heading', { name: 'Mina hus' })).toBeVisible();
  await expect(menu.getByRole('heading', { name: 'Inställningar' })).toBeVisible();
  await expect(menu.getByLabel(/^Tjocklek/)).toBeVisible();
  // Menyn stängs när man sparar, börjar om eller öppnar ett sparat hus, så att huset syns (ägarens önskan).
  const menuToggle = phoneToolbar.getByRole('button', { name: 'Mer', exact: true });
  await menu.getByLabel('Namn', { exact: true }).fill('Mobilhuset');
  await menu.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(menuToggle).toBeFocused();
  // Även när man ersätter ett hus med samma namn.
  await menuToggle.click();
  await menu.getByRole('button', { name: 'Spara', exact: true }).click();
  // Knappen visar bara Ja, ersätt; skärmläsaren får husets namn (ägarens val).
  const replace = menu.getByRole('button', { name: 'Ja, ersätt Mobilhuset' });
  await expect(replace).toHaveText('Ja, ersätt');
  await replace.click();
  await expect(menu).toHaveCount(0);
  await menuToggle.click();
  await menu.getByRole('button', { name: 'Börja om' }).click();
  await menu.getByRole('button', { name: 'Ja, börja om' }).click();
  await expect(menu).toHaveCount(0);
  await expect(menuToggle).toBeFocused();
  await menuToggle.click();
  await menu.getByRole('button', { name: 'Öppna Mobilhuset' }).click();
  await expect(menu).toHaveCount(0);
  await phone.close();
});

test('visar en hand över det som går att trycka på i 3D-vyn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await waitForViewToSettle(page);
  const canvas = page.locator('.viewport canvas');
  // Över taket blir pekaren en hand (ägarens önskan), och utanför huset blir den vanlig igen.
  await page.mouse.move(500, 300);
  await expect(canvas).toHaveCSS('cursor', 'pointer');
  await page.mouse.move(60, 700);
  await expect(canvas).toHaveCSS('cursor', 'auto');
});
