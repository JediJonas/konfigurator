import { expect, test } from '@playwright/test';

test('lägger ett takfönster på taket och visar det under Tak', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const roof = page.getByRole('button', { name: 'Tak', exact: true });
  if ((await roof.getAttribute('aria-expanded')) !== 'true') await roof.click();
  await page.getByRole('button', { name: 'Lägg till takfönster på tak sida 1' }).click();
  await expect(page.locator('[data-group-key="group.roof"]').getByRole('heading', { name: 'Takfönster 1' })).toBeVisible();
  await expect(page.getByLabel('Läge längs taket')).toBeVisible();
  await expect(page.getByLabel(/^Avstånd från takfoten/)).toBeVisible();
  await expect(page.getByLabel(/^Form/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
