import { expect, test } from '@playwright/test';

test('visar var man är och går tillbaka med brödsmulan', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const breadcrumb = page.getByRole('navigation', { name: 'Du är här' });
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await expect(breadcrumb).toHaveText(/Huset.*Sektion 1.*Vägg 2/);
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Vägg 2');
  await breadcrumb.getByRole('button', { name: 'Gå till sektion 1' }).click();
  await expect(page.getByRole('button', { name: 'Vägg 2', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(breadcrumb.locator('[aria-current="location"]')).toHaveText('Sektion 1');
  await breadcrumb.getByRole('button', { name: 'Gå till huset' }).click();
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toHaveAttribute('aria-expanded', 'false');
});

test('lägger till ett fönster med snabbvalen i 3D-vyn och tar bort det igen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  const wallActions = page.getByRole('toolbar', { name: 'Snabbval för vägg 2' });
  await wallActions.getByRole('button', { name: 'Fönster' }).click();
  await expect(page.getByRole('button', { name: 'Fönster 1', exact: true })).toHaveAttribute('aria-expanded', 'true');
  const windowActions = page.getByRole('toolbar', { name: 'Snabbval för fönster 1' });
  await windowActions.getByRole('button', { name: 'Ta bort', exact: true }).click();
  await windowActions.getByRole('button', { name: 'Ja, ta bort', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fönster 1', exact: true })).toHaveCount(0);
});

test('visar ritningens sidor under fliken Ritning och går tillbaka till Bygg', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Ritning' }).click();
  await expect(page.getByRole('tab', { name: 'Ritning' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /^Sida 1 av \d+$/ })).toBeVisible();
  await expect(page.getByText(/\d+ sidor · \d+ delar att skära/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Byggordning' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ladda ner ritning (PDF)' })).toBeEnabled();
  await page.getByRole('tab', { name: 'Bygg' }).click();
  await expect(page.getByRole('img', { name: /^Sida 1 av/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Vägg 2', exact: true })).toBeVisible();
});
