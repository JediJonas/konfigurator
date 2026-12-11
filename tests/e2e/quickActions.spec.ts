import { expect, test } from '@playwright/test';
import { openFirstSection } from './panelSections';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openFirstSection(page);
});

test('kopierar ett fönster och klistrar in det på en vägg, och tar bort det med Delete', async ({ page }) => {
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await page.getByRole('toolbar', { name: 'Snabbval för vägg 2' }).getByRole('button', { name: 'Fönster' }).click();
  const windowActions = page.getByRole('toolbar', { name: 'Snabbval för fönster 1' });
  await windowActions.getByRole('button', { name: 'Kopiera', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Fönster 1 är kopierad.' })).toBeVisible();
  await page.getByRole('button', { name: 'Vägg 4', exact: true }).click();
  await page.getByRole('toolbar', { name: 'Snabbval för vägg 4' }).getByRole('button', { name: 'Klistra in fönster', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fönster 2', exact: true })).toHaveAttribute('aria-expanded', 'true');
  // Delete visar frågan för det markerade fönstret.
  await page.locator('canvas').first().hover();
  await page.keyboard.press('Delete');
  const copyActions = page.getByRole('toolbar', { name: 'Snabbval för fönster 2' });
  // Bara frågan och svaren syns, inte Kopiera.
  await expect(copyActions.getByRole('button', { name: 'Kopiera', exact: true })).toBeHidden();
  // "Ja, ta bort" är förvalt, så att Enter bekräftar.
  await expect(copyActions.getByRole('button', { name: 'Ja, ta bort', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Fönster 2', exact: true })).toHaveCount(0);
  // Ctrl+V klistrar in på väggen som är vald.
  await expect(page.getByRole('toolbar', { name: 'Snabbval för vägg 4' })).toBeVisible();
  await page.keyboard.press('Control+v');
  await expect(page.getByRole('button', { name: 'Fönster 2', exact: true })).toHaveAttribute('aria-expanded', 'true');
});

test('kopierar en sektion till en annan vägg, med Ta bort bara på sektioner som går att ta bort', async ({ page }) => {
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await page.getByRole('toolbar', { name: 'Snabbval för vägg 2' }).getByRole('button', { name: 'Sektion' }).click();
  const sectionActions = page.getByRole('toolbar', { name: 'Snabbval för sektion 2' });
  await expect(sectionActions.getByRole('button', { name: 'Ta bort', exact: true })).toBeVisible();
  await sectionActions.getByRole('button', { name: 'Kopiera', exact: true }).click();
  await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  await page.getByRole('button', { name: 'Vägg 4', exact: true }).click();
  await page.getByRole('toolbar', { name: 'Snabbval för vägg 4' }).getByRole('button', { name: 'Klistra in sektion', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Du är här' })).toContainText('Sektion 3');
  // Sektionen på fatet har Kopiera men inte Ta bort.
  await page.getByRole('navigation', { name: 'Du är här' }).getByRole('button', { name: 'Gå till hus' }).click();
  await page.getByRole('button', { name: 'Sektion 1', exact: true }).click();
  const hostActions = page.getByRole('toolbar', { name: 'Snabbval för sektion 1' });
  await expect(hostActions.getByRole('button', { name: 'Kopiera', exact: true })).toBeVisible();
  await expect(hostActions.getByRole('button', { name: 'Ta bort', exact: true })).toHaveCount(0);
});
