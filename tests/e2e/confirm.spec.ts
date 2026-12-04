import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test('börjar om från början och glömmer det sparade huset', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.getByRole('button', { name: 'Börja om' }).click();
  // Man får bekräfta först, och kan ångra sig.
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.getByRole('button', { name: 'Börja om' }).click();
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sektion 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toHaveCount(0);
});

test.describe('pekskärm', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test('rullar fram knapparna för att bekräfta när man trycker på Ta bort', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Visa konfiguration' }).click();
    await openWall(page, 'Vägg 2');
    await page.getByRole('button', { name: 'Lägg till fönster' }).click();
    const remove = page.getByRole('button', { name: 'Ta bort fönster 1' });
    const content = page.locator('.panel-content');
    // Knappen står längst ner i arket, så att bekräftelsen hamnar nedanför kanten.
    await remove.evaluate((button) => {
      const container = button.closest('.panel-content');
      if (!container) throw new Error('Panelen saknas');
      const gap = container.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom;
      container.scrollTop -= gap;
    });
    await page.waitForTimeout(300);
    // Knappen visar bara "Ta bort"; namnet står i frågan och i namnet för skärmläsare.
    await expect(remove).toHaveText('Ta bort');
    await remove.tap();
    await expect(page.getByText('Vill du ta bort fönster 1?')).toBeVisible();
    const confirm = page.getByRole('button', { name: 'Ja, ta bort fönster 1' });
    await expect(confirm).toHaveText('Ja, ta bort');
    const cancel = page.getByRole('button', { name: 'Avbryt' });
    await expect
      .poll(async () => {
        const [contentBox, confirmBox, cancelBox] = await Promise.all([content.boundingBox(), confirm.boundingBox(), cancel.boundingBox()]);
        if (!contentBox || !confirmBox || !cancelBox) return false;
        return Math.max(confirmBox.y + confirmBox.height, cancelBox.y + cancelBox.height) <= contentBox.y + contentBox.height + 1;
      })
      .toBe(true);
    await expect(page.getByRole('button', { name: 'Dölj konfiguration' })).toBeInViewport();
    // "Ja, ta bort" är förvalt, så att Enter bekräftar.
    await expect(confirm).toBeFocused();
    await confirm.tap();
    await expect(page.getByRole('heading', { name: 'Fönster 1' })).toHaveCount(0);
  });
});

async function openWall(page: Page, name: string) {
  const wall = page.getByRole('button', { name, exact: true });
  if ((await wall.getAttribute('aria-expanded')) !== 'true') await wall.click();
}

test('Ta bort har halv bredd och papperskorg som de andra knapparna, och Esc ångrar sig', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWall(page, 'Vägg 2');
  await page.getByRole('button', { name: 'Lägg till fönster' }).click();
  const remove = page.getByRole('button', { name: 'Ta bort fönster 1' });
  await expect(remove.locator('svg')).toHaveCount(1);
  const body = remove.locator('xpath=..');
  const [removeBox, bodyBox] = await Promise.all([remove.boundingBox(), body.boundingBox()]);
  if (!removeBox || !bodyBox) throw new Error('Knappen saknas');
  // Halv bredd till vänster i objektets rutnät för knappar (ägarens önskan).
  expect(Math.abs(removeBox.x - bodyBox.x)).toBeLessThan(2);
  expect(removeBox.width).toBeLessThan(bodyBox.width * 0.55);
  await remove.click();
  await expect(page.getByRole('button', { name: 'Ja, ta bort fönster 1' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Ja, ta bort fönster 1' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Fönster 1' })).toBeVisible();
});
