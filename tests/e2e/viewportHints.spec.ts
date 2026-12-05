import { expect, test } from '@playwright/test';

test('visar tipsen om piltangenterna en gång var när ett fönster är markerat', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('konfigurator.hintSeen.view', '1'));
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  const moveHint = page.getByText('Tryck på piltangenterna för att flytta.');
  const resizeHint = page.getByText('Håll ned Skift och tryck på piltangenterna för att ändra storleken.');
  await expect(moveHint).toHaveCount(0);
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
