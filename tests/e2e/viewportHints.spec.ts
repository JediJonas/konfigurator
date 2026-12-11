import { expect, test } from '@playwright/test';

test('visar tipsen om piltangenterna en gång var när ett fönster är markerat', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('konfigurator.hintSeen.view', '1'));
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  const moveHint = page.getByText('Tryck på piltangenterna för att flytta.');
  const resizeHint = page.getByText('Håll ned Shift och tryck på piltangenterna för att ändra storleken.');
  await expect(moveHint).toHaveCount(0);
  // Ett hus med bara en sektion öppnas med Hus valt och ingen sektion utfälld.
  await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  await expect(moveHint).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(moveHint).toHaveCount(0);
  await expect(resizeHint).toBeVisible();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(resizeHint).toHaveCount(0);
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(moveHint).toHaveCount(0);
  await expect(resizeHint).toHaveCount(0);
});

test('visar tipset om att trycka på en vägg eller på taket efter zoom, tills man har tryckt', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.addInitScript(() => localStorage.setItem('konfigurator.hintSeen.view', '1'));
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  const pickHint = page.getByText('Tryck på vägg eller tak för att lägga till något.');
  await expect(pickHint).toBeVisible();
  await page.waitForTimeout(1500);
  const box = await page.locator('.viewport canvas').boundingBox();
  if (!box) throw new Error('3D-vyn saknas');
  // Mitt i vyn står huset.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(pickHint).toHaveCount(0);
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(pickHint).toHaveCount(0);
});

test.describe('i mobilen', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test('visar tipset om Visa konfiguration när ett fönster är markerat, tills man fällt upp arket', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('konfigurator.hintSeen.view', '1');
      localStorage.setItem('konfigurator.hintSeen.pick', '1');
    });
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    const sheetHint = page.getByText('Tryck på Visa konfiguration för att ändra läge eller storlek.');
    await expect(sheetHint).toHaveCount(0);
    await page.getByRole('button', { name: 'Visa konfiguration' }).click();
    await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
    await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
    await page.getByRole('button', { name: 'Lägg till fönster' }).click();
    await page.getByRole('button', { name: 'Dölj konfiguration' }).click();
    // Att fälla upp arket innan något var markerat räknas, så tipset har redan gjort sitt.
    await expect(sheetHint).toHaveCount(0);
  });

  test('visar tipset om Visa konfiguration efter ett nytt fönster från snabbvalen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('konfigurator.hintSeen.view', '1'));
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForTimeout(1500);
    const box = await page.locator('.viewport canvas').boundingBox();
    if (!box) throw new Error('3D-vyn saknas');
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.6);
    const quickAddHint = page.getByText('Välj i snabbmenyn ovanför vad du vill lägga till.');
    await expect(quickAddHint).toBeVisible();
    await page
      .getByRole('button', { name: /Fönster/ })
      .first()
      .click();
    await expect(quickAddHint).toHaveCount(0);
    const sheetHint = page.getByText('Tryck på Visa konfiguration för att ändra läge eller storlek.');
    await expect(sheetHint).toBeVisible();
    await expect(page.getByText('Tryck på piltangenterna för att flytta.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Visa konfiguration' }).click();
    await expect(sheetHint).toHaveCount(0);
    await page.reload();
    await expect(page.locator('canvas')).toBeVisible();
    await expect(sheetHint).toHaveCount(0);
  });
});
