import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test('har samma avstånd mellan måttfälten som mellan Form och Spröjs, och felet tar ingen plats', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
  const window = page.locator('.panel-section', { has: page.getByRole('heading', { name: 'Fönster 1' }) }).last();
  // Avståndet från ett fälts kontroll till nästa fälts överkant, så att en tom rad under kontrollen räknas med.
  const fieldGap = async (upper: { role: 'combobox' | 'spinbutton'; name: string }, lower: { role: 'combobox' | 'spinbutton'; name: string }) => {
    const lowerField = await window
      .getByRole(lower.role, { name: lower.name, exact: true })
      .locator('xpath=ancestor::div[contains(@class, "field")][1]')
      .elementHandle();
    // Båda mäts på en gång, eftersom panelen kan rulla mot det nya fönstret medan testet mäter.
    return window
      .getByRole(upper.role, { name: upper.name, exact: true })
      .evaluate((control, field) => field!.getBoundingClientRect().top - control.getBoundingClientRect().bottom, lowerField);
  };
  const form = { role: 'combobox', name: 'Form' } as const;
  const mullions = { role: 'combobox', name: 'Spröjs' } as const;
  const width = { role: 'spinbutton', name: 'Bredd (mm)' } as const;
  const height = { role: 'spinbutton', name: 'Höjd (mm)' } as const;
  const selectGap = await fieldGap(form, mullions);
  expect(selectGap).toBeGreaterThan(0);
  expect(await fieldGap(width, height)).toBeCloseTo(selectGap, 0);
  const gapBefore = await fieldGap(width, height);
  await window.getByRole('spinbutton', { name: 'Bredd (mm)', exact: true }).fill('1');
  await expect(page.getByText(/Välj ett värde mellan/)).toBeVisible();
  expect(await fieldGap(width, height)).toBe(gapBefore);
});

async function openWall(page: Page, name: string) {
  const wall = page.getByRole('button', { name, exact: true });
  if ((await wall.getAttribute('aria-expanded')) !== 'true') await wall.click();
}
