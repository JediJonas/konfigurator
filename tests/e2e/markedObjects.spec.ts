import { expect, test } from '@playwright/test';
import { openFirstSection } from './panelSections';

/** Fönstren på vägg 1 i 3D-vyn från startvinkeln, 1280 × 800, med två fönster på väggen. */
const LEFT_WINDOW = { x: 305, y: 515 };
const RIGHT_WINDOW = { x: 360, y: 530 };

test('markerar två fönster med Ctrl-klick, ändrar storleken på båda med Shift + pil och tar bort båda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openFirstSection(page);
  for (let count = 0; count < 2; count++) {
    await page.getByRole('button', { name: 'Vägg 1', exact: true }).click();
    await page.getByRole('toolbar', { name: 'Snabbval för vägg 1' }).getByRole('button', { name: 'Fönster' }).click();
    await expect(page.getByRole('button', { name: `Fönster ${count + 1}`, exact: true })).toBeVisible();
  }
  await page.mouse.click(LEFT_WINDOW.x, LEFT_WINDOW.y);
  await page.keyboard.down('Control');
  await page.mouse.click(RIGHT_WINDOW.x, RIGHT_WINDOW.y);
  await page.keyboard.up('Control');
  const marked = page.getByRole('toolbar', { name: 'Snabbval för fönster 1 och fönster 2' });
  await expect(marked).toBeVisible();

  await page.keyboard.press('Shift+ArrowUp');
  await expect(page.getByRole('spinbutton', { name: 'Höjd (mm)' }).last()).toHaveValue('50');
  await page.getByRole('button', { name: 'Fönster 2', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Höjd (mm)' }).last()).toHaveValue('50');

  // Panelen öppnade bara ett fönster; markera båda igen och ta bort dem.
  await page.mouse.click(LEFT_WINDOW.x, LEFT_WINDOW.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(RIGHT_WINDOW.x, RIGHT_WINDOW.y);
  await page.keyboard.up('Shift');
  await expect(marked).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(page.getByText('Vill du ta bort fönster 1 och fönster 2?')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Fönster \d$/ })).toHaveCount(0);
});
