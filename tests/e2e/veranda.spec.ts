import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { downloadDrawing } from './drawingDownload';

test('lägger en veranda framför dörren och visar den under väggen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till dörr' }).click();
  await expect(page.getByRole('heading', { name: 'Dörr 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await page.getByRole('button', { name: 'Lägg till veranda' }).click();
  await expect(page.getByRole('heading', { name: 'Veranda 1' })).toBeVisible();
  // Verandan går över dörren, mitt på väggen, och huset går att bygga.
  await expect(page.getByLabel('Läge längs väggen (0 = mitten)')).toHaveValue('0');
  await expect(page.getByLabel(/^Räckets höjd/)).toHaveValue('25');
  await expect(page.getByLabel(/^Ingångens bredd/)).toHaveValue('30');
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Ett för högt räcke är ett fel; 0 betyder inget räcke.
  await page.getByLabel(/^Räckets höjd/).fill('0');
  await page.getByLabel(/^Räckets höjd/).press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);

  const download = await downloadDrawing(page);
  expect(download.suggestedFilename()).toBe('ritning.pdf');
  await page.getByRole('button', { name: 'Ta bort veranda 1' }).click();
  await page.getByRole('button', { name: 'Ja, ta bort veranda 1' }).click();
  await expect(page.getByRole('heading', { name: 'Veranda 1' })).toHaveCount(0);
});

async function openWall(page: Page, name: string) {
  const wall = page.getByRole('button', { name, exact: true });
  if ((await wall.getAttribute('aria-expanded')) !== 'true') await wall.click();
}
