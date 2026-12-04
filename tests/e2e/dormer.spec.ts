import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { downloadDrawing } from './drawingDownload';

test('lägger en takkupa på taket och visar den under Tak', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Tak');
  await page.getByRole('button', { name: 'Lägg till takkupa ovanför vägg 2' }).click();
  await expect(page.getByRole('heading', { name: 'Takkupa 1' })).toBeVisible();
  await expect(page.getByLabel('Läge längs taket (0 = mitten)')).toHaveValue('0');
  await expect(page.getByLabel(/^Avstånd från takfoten/)).toBeVisible();
  // Kupan sitter under Tak, inte som en egen sektion på toppnivån.
  await expect(page.locator('[data-group-key="group.roof"]').getByRole('heading', { name: 'Takkupa 1' })).toBeVisible();

  // Fältet ger bara lägen där kupan har 10 mm helt tak mot takfoten.
  const eaveDistance = page.getByLabel(/^Avstånd från takfoten/);
  // Gränserna räknas vid sidan av; vänta tills de är kända, annars gäller schemats.
  await expect(eaveDistance).toHaveAttribute('min', '10', { timeout: 15_000 });
  // Ett värde utanför gränserna används inte; kupan står kvar där den föreslogs.
  const proposed = await eaveDistance.inputValue();
  await eaveDistance.fill('0');
  await eaveDistance.blur();
  await expect(eaveDistance).toHaveValue(proposed);

  // En ny kupa får ett fönster i framväggen direkt, under kupan.
  const dormer = page.locator('[data-instance-id="S1:K1"]');
  const dormerWindow = dormer.getByRole('button', { name: /^Fönster \d+$/ });
  await expect(dormerWindow).toBeVisible();
  await dormerWindow.click();
  // Fönstret i kupan räknas under kupan och har id:t S1:K1:F1 i ritningen.
  await expect(page.locator('[data-instance-id="S1:K1:F1"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Takkupa 1' })).toBeVisible();
  await expect(dormer.getByRole('button', { name: 'Lägg till fönster' })).toBeVisible();
  // + Fönster och Ta bort står bredvid varandra med halv bredd (ägarens önskan).
  const addBox = await dormer.getByRole('button', { name: 'Lägg till fönster' }).boundingBox();
  const removeBox = await page.getByRole('button', { name: 'Ta bort takkupa 1' }).boundingBox();
  expect(Math.abs((addBox?.y ?? 0) - (removeBox?.y ?? -100))).toBeLessThan(2);
  expect(Math.abs((addBox?.width ?? 0) - (removeBox?.width ?? -100))).toBeLessThan(2);

  const download = await downloadDrawing(page);
  expect(download.suggestedFilename()).toBe('ritning.pdf');
  await page.getByRole('button', { name: 'Ta bort takkupa 1' }).click();
  await page.getByRole('button', { name: 'Ja, ta bort takkupa 1' }).click();
  await expect(page.getByRole('heading', { name: 'Takkupa 1' })).toHaveCount(0);
});

async function openWall(page: Page, name: string) {
  const wall = page.getByRole('button', { name, exact: true });
  if ((await wall.getAttribute('aria-expanded')) !== 'true') await wall.click();
}
