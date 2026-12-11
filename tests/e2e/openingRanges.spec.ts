import { expect, test } from '@playwright/test';
import { openWall } from './panelSections';

test('fönstrets fält stannar där fönstret inte går att bygga, även när sektionen är öppen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  // Mallens vägg är längre än fönstrets största bredd i schemat, så väggen kortas först.
  const wallLength = page.getByLabel(/^Längd/);
  await wallLength.fill('180');
  await wallLength.blur();
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  const window = page.locator('[data-instance-id="S1:F1"]');
  const width = window.getByLabel(/^Bredd/);
  // Väggen är 180 mm; fönstret behöver 5 mm hel vägg på var sida.
  await expect(width).toHaveAttribute('max', '160');
  await expect(window.getByLabel(/^Höjd över golvet/)).not.toHaveAttribute('max', '300');
  await expect(page.getByRole('alert')).toHaveCount(0);
});
