import { expect, test } from '@playwright/test';
import { openFirstSection, openWall } from './panelSections';
import { waitForViewToSettle } from './viewPixels';

test('fäller ut ett barn i taget i en sektion', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openFirstSection(page);

  // Inuti sektionen är bara ett barn utfällt: en vägg eller Tak.
  await page.getByRole('button', { name: 'Vägg 2', exact: true }).click();
  await page.getByRole('button', { name: 'Tak', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tak', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^Vägg \d$/, expanded: true })).toHaveCount(0);
});

test('stänger Inställningar uppe till höger när man trycker på en vägg i 3D-vyn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const settings = page.getByRole('button', { name: 'Inställningar', exact: true });
  await settings.click();
  await expect(page.getByRole('region', { name: 'Inställningar' })).toBeVisible();
  await waitForViewToSettle(page);
  await page.mouse.click(540, 660);
  await expect(page.getByRole('region', { name: 'Inställningar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Vägg \d$/, expanded: true })).toHaveCount(1);
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
});

test('fäller ut kupans tak eller fönstret i kupan, inte båda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Tak');
  await page.getByRole('button', { name: 'Lägg till takkupa på tak sida 1' }).click();
  const dormer = page.locator('[data-instance-id="S1:K1"]');
  const dormerRoof = dormer.getByRole('button', { name: 'Kupans tak', exact: true });
  const dormerWindow = dormer.getByRole('button', { name: /^Fönster \d+$/ });
  await dormerWindow.click();
  await expect(dormerWindow).toHaveAttribute('aria-expanded', 'true');
  await dormerRoof.click();
  await expect(dormerRoof).toHaveAttribute('aria-expanded', 'true');
  await expect(dormerWindow).toHaveAttribute('aria-expanded', 'false');
  await dormerWindow.click();
  await expect(dormerWindow).toHaveAttribute('aria-expanded', 'true');
  await expect(dormerRoof).toHaveAttribute('aria-expanded', 'false');
});
