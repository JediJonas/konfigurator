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
  const pickHint = page.getByText('Tryck på en vägg eller på taket för att lägga till t.ex. fönster eller bygga till en sektion.');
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
