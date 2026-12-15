import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { countHousePixels, isSameView, takeViewSnapshot, waitForViewToSettle } from './viewPixels';
import { openWall } from './panelSections';

test('sparar ett hus under ett namn och öppnar det igen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addWindow(page);
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Kyrkan');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  // Rutan stängs när huset är sparat, så att huset syns, och fokus går till knappen (ägarens önskan).
  const savedHousesButton = page.getByRole('button', { name: 'Mina hus', exact: true });
  await expect(page.getByRole('region', { name: 'Mina hus' })).toHaveCount(0);
  await expect(savedHousesButton).toBeFocused();
  // Verktygsfältet visar domänen och husets namn i stället för appens namn.
  await expect(page.locator('.toolbar-title')).toHaveText('Pepparkakshus· Kyrkan');
  await openSavedHouses(page);
  await expect(page.getByRole('list', { name: 'Sparade hus' }).getByText('Kyrkan', { exact: true })).toBeVisible();
  // Datumet står uppe till höger bredvid namnet, utan ordet "Ändrat" (ägarens önskan).
  const savedName = await page.getByRole('list', { name: 'Sparade hus' }).getByText('Kyrkan', { exact: true }).boundingBox();
  const savedDate = page.getByRole('list', { name: 'Sparade hus' }).locator('time');
  await expect(savedDate).not.toContainText('Ändrat');
  const dateBox = await savedDate.boundingBox();
  expect(dateBox!.x).toBeGreaterThan(savedName!.x + savedName!.width);
  expect(Math.abs(dateBox!.y - savedName!.y)).toBeLessThan(savedName!.height);
  // Börja om och öppna det sparade huset igen. Rutan Inställningar stängs efter Ja, börja om.
  const settingsButton = page.getByRole('button', { name: 'Inställningar', exact: true });
  await settingsButton.click();
  await page.getByRole('button', { name: 'Börja om' }).click();
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Inställningar' })).toHaveCount(0);
  await expect(settingsButton).toBeFocused();
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Öppna Kyrkan' }).click();
  await expect(page.getByRole('region', { name: 'Mina hus' })).toHaveCount(0);
  await expect(savedHousesButton).toBeFocused();
  await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  await openWall(page, 'Vägg 2');
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
  // Huset finns kvar efter en omladdning.
  await page.reload();
  await openSavedHouses(page);
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('Kyrkan');
  const remove = page.getByRole('button', { name: 'Ta bort Kyrkan' });
  await expect(remove).toHaveText('Ta bort');
  await remove.click();
  const confirm = page.getByRole('button', { name: 'Ja, ta bort Kyrkan' });
  await expect(confirm).toHaveText('Ja, ta bort');
  await confirm.click();
  await expect(page.getByText('Inga sparade hus än.', { exact: false })).toBeVisible();
});

test('öppnar ett hus från en delad länk på en annan enhet', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('/');
  await addWindow(page);
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Kyrkan');
  await page.getByRole('button', { name: 'Dela länk' }).click();
  await expect(page.getByText('Länken är kopierad.')).toBeVisible();
  const link = await page.getByLabel('Länk till huset').inputValue();
  expect(link).toContain('#hus=1.');
  // Ett tryck i fältet markerar hela länken, och Kopiera kopierar den igen.
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByLabel('Länk till huset').click();
  expect(await page.getByLabel('Länk till huset').evaluate((input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!)).toBe(link.length);
  await page.getByRole('button', { name: 'Kopiera länken' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  // En annan enhet har ett eget sparat hus, som Ångra tar tillbaka.
  const other = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const phone = await other.newPage();
  await phone.goto(link);
  await expect(phone.getByText('Huset från länken är öppnat.', { exact: false })).toBeVisible();
  expect(new URL(phone.url()).hash).toBe('');
  // Notisen står ovanpå 3D-vyn och arket är nerfällt.
  await phone.getByRole('button', { name: 'Stäng meddelandet' }).click();
  await expect(phone.getByText('Huset från länken är öppnat.', { exact: false })).toHaveCount(0);
  await phone.getByRole('button', { name: 'Visa konfiguration' }).click();
  // Ingen sektion står öppen och inget är markerat.
  await expect(phone.getByRole('button', { name: 'Sektion 1', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(phone.getByRole('button', { name: /^Vägg \d$/ })).toHaveCount(0);
  await phone.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  // Det man står på har en ram.
  await expect(phone.locator('[data-current]')).toHaveAttribute('data-instance-id', 'S1');
  await openWall(phone, 'Vägg 2');
  await expect(phone.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
  await phone.getByRole('button', { name: 'Ångra', exact: true }).click();
  await expect(phone.getByRole('heading', { name: 'Fönster 1' })).toHaveCount(0);
  await context.close();
  await other.close();
});

test('ställer in kameran på huset när ett sparat hus öppnas', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto('/');
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Kyrkan');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await waitForViewToSettle(page);
  const atStart = await countHousePixels(page);
  await page.locator('.viewport canvas').hover();
  for (let step = 0; step < 12; step++) await page.mouse.wheel(0, 200);
  await waitForViewToSettle(page);
  expect(await countHousePixels(page)).toBeLessThan(atStart * 0.7);
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Öppna Kyrkan' }).click();
  await waitForViewToSettle(page);
  expect(await countHousePixels(page)).toBeGreaterThan(atStart * 0.8);
});

test('öppnar ett sparat hus med vinkeln det sparades med', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto('/');
  await waitForViewToSettle(page);
  const view = page.locator('.viewport canvas');
  // Vrider och zoomar vyn bort från startläget.
  await view.hover();
  await page.mouse.down();
  await page.mouse.move(420, 380, { steps: 8 });
  await page.mouse.up();
  for (let step = 0; step < 3; step++) await page.mouse.wheel(0, 200);
  await waitForViewToSettle(page);
  const saved = await takeViewSnapshot(page);
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Kyrkan');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.locator('.toolbar-house-name')).toHaveText('· Kyrkan');
  // Centrera ändrar vyn; Öppna ger tillbaka den sparade.
  await page.getByRole('button', { name: 'Centrera' }).click();
  await waitForViewToSettle(page);
  expect(isSameView(await takeViewSnapshot(page), saved)).toBe(false);
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Öppna Kyrkan' }).click();
  // Vyn ändras först när huset har öppnats, och då stängs rutan.
  await expect(page.getByRole('region', { name: 'Mina hus' })).toHaveCount(0);
  await waitForViewToSettle(page);
  expect(isSameView(await takeViewSnapshot(page), saved)).toBe(true);
});

test('öppnar en delad länk med vinkeln den delades med', async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('/');
  await waitForViewToSettle(page);
  const view = page.locator('.viewport canvas');
  await view.hover();
  await page.mouse.down();
  await page.mouse.move(420, 380, { steps: 8 });
  await page.mouse.up();
  await waitForViewToSettle(page);
  const shared = await takeViewSnapshot(page);
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Dela länk' }).click();
  const link = await page.getByLabel('Länk till huset').inputValue();
  const other = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
  await other.goto(link);
  await expect(other.getByText('Huset från länken är öppnat.', { exact: false })).toBeVisible();
  await waitForViewToSettle(other);
  expect(isSameView(await takeViewSnapshot(other), shared)).toBe(true);
  await context.close();
});

async function addWindow(page: Page) {
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
}

async function openSavedHouses(page: Page) {
  const group = page.getByRole('button', { name: 'Mina hus', exact: true });
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
}

/** Fäller ut en vägg på den öppna sektionen, t.ex. "Vägg 1". */

/** Ett hus som öppnas medan Ritning är vald visas på ritningen, även i översiktsbilden. */
test('visar det öppnade huset på ritningen när Ritning är vald', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addWindow(page);
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Med fönster');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.locator('.toolbar-house-name')).toHaveText('· Med fönster');
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.getByRole('button', { name: 'Börja om' }).click();
  await expect(page.locator('.toolbar-house-name')).toHaveText('· Med fönster');
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  // Börja om tar bort namnet (ägarens önskan).
  await expect(page.locator('.toolbar-house-name')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Ritning' }).click();
  const counts = page.locator('.drawing-summary-counts');
  const countsBefore = await counts.textContent();
  const overviewBefore = await readOverviewImage(page);
  expect(overviewBefore).not.toBe('');
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Öppna Med fönster' }).click();
  await expect(page.locator('.toolbar-house-name')).toHaveText('· Med fönster');
  await expect(counts).not.toHaveText(countsBefore ?? '');
  await expect.poll(() => readOverviewImage(page)).not.toBe(overviewBefore);
});

/** Bilden på ritningens första sida, som den står i sidans SVG. */
async function readOverviewImage(page: Page): Promise<string> {
  const firstPage = page.locator('.drawing-page img').first();
  await expect(firstPage).toBeVisible();
  const svg = decodeURIComponent(((await firstPage.getAttribute('src')) ?? '').split(',').slice(1).join(','));
  return /href="(data:image\/png;base64,[^"]+)"/.exec(svg)?.[1] ?? '';
}

test('öppnar inget fönster när ett sparat hus öppnas ovanpå ett hus där fönstret saknas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addWindow(page);
  await openSavedHouses(page);
  await page.getByLabel('Namn', { exact: true }).fill('Kyrkan');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.getByRole('button', { name: 'Börja om' }).click();
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  // Fönstrets id finns inte i mallen, men fönstret är inte tillagt och ska inte öppnas eller markeras.
  await openSavedHouses(page);
  await page.getByRole('button', { name: 'Öppna Kyrkan' }).click();
  await expect(page.locator('.toolbar-title')).toHaveText('Pepparkakshus· Kyrkan');
  await expect(page.getByRole('toolbar', { name: /^Snabbval för/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toHaveAttribute('aria-expanded', 'false');
});
