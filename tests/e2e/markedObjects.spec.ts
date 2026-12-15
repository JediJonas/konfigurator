import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { openFirstSection } from './panelSections';
import { waitForViewToSettle } from './viewPixels';

/** Fönstren på vägg 1 i 3D-vyn från startvinkeln, 1280 × 800, med två fönster på väggen. */
const LEFT_WINDOW = { x: 305, y: 515 };
const RIGHT_WINDOW = { x: 360, y: 530 };

/**
 * Lägger två fönster på vägg 1 och markerar båda med `modifier`-klick, efter
 * ett vanligt klick på det första eller, med `isStartingOnWall`, med väggen vald
 * och båda klickade med `modifier`.
 */
async function markTwoWindows(page: Page, modifier: 'Control' | 'Shift', isStartingOnWall = false) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openFirstSection(page);
  for (let count = 0; count < 2; count++) {
    await page.getByRole('button', { name: 'Vägg 1', exact: true }).click();
    await page.getByRole('toolbar', { name: 'Snabbval för vägg 1' }).getByRole('button', { name: 'Fönster' }).click();
    await expect(page.getByRole('button', { name: `Fönster ${count + 1}`, exact: true })).toBeVisible();
  }
  // Fönstren ritas i 3D-vyn efter panelen, och i CI långsamt; klicka först när bilden står still.
  await waitForViewToSettle(page);
  if (isStartingOnWall) {
    await page.getByRole('button', { name: 'Vägg 1', exact: true }).click();
    await expect(page.getByRole('toolbar', { name: 'Snabbval för vägg 1' })).toBeVisible();
  } else {
    await page.mouse.click(LEFT_WINDOW.x, LEFT_WINDOW.y);
    await expect(page.getByRole('toolbar', { name: /^Snabbval för fönster \d$/ })).toBeVisible();
  }
  await page.keyboard.down(modifier);
  if (isStartingOnWall) await page.mouse.click(LEFT_WINDOW.x, LEFT_WINDOW.y);
  await page.mouse.click(RIGHT_WINDOW.x, RIGHT_WINDOW.y);
  await page.keyboard.up(modifier);
  await expect(page.getByRole('toolbar', { name: 'Snabbval för fönster 1 och fönster 2' })).toBeVisible();
}

test('markerar bara fönstren, inte sektionen, när väggen var vald före Ctrl-klicken', async ({ page }) => {
  await markTwoWindows(page, 'Control', true);
  await expect(page.getByRole('toolbar', { name: 'Snabbval för fönster 1 och fönster 2' }).getByRole('button', { name: 'Kopiera' })).toBeVisible();
});

test('kopierar två markerade fönster med Ctrl+C och klistrar in båda på en annan vägg med Ctrl+V', async ({ page }) => {
  await markTwoWindows(page, 'Shift');
  await page.keyboard.press('Control+c');
  await expect(page.getByText('Fönster 1 och fönster 2 är kopierade.')).toBeVisible();
  await page.getByRole('button', { name: 'Vägg 3', exact: true }).click();
  await page.keyboard.press('Control+v');
  // Fönstren numreras i sektionen, så kopiorna på vägg 3 blir fönster 3 och 4.
  await expect(page.getByRole('button', { name: 'Fönster 3', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fönster 4', exact: true })).toBeVisible();
  // Kopiorna står markerade efteråt, så att de kan flyttas tillsammans.
  await expect(page.getByRole('toolbar', { name: 'Snabbval för fönster 3 och fönster 4' })).toBeVisible();
});

test('markerar två fönster med Ctrl-klick, ändrar storleken på båda med Shift + pil och tar bort båda', async ({ page }) => {
  await markTwoWindows(page, 'Control');
  const marked = page.getByRole('toolbar', { name: 'Snabbval för fönster 1 och fönster 2' });
  await expect(marked).toBeVisible();

  // Ett fält i panelen ändrar båda (ägarens önskan).
  const width = page.getByRole('spinbutton', { name: 'Bredd (mm)' }).last();
  await width.fill('25');
  await width.press('Tab');
  await expect(page.getByRole('toolbar', { name: 'Snabbval för fönster 1 och fönster 2' })).toBeVisible();
  await page.keyboard.press('Shift+ArrowUp');
  await expect(page.getByRole('spinbutton', { name: 'Höjd (mm)' }).last()).toHaveValue('50');
  await page.getByRole('button', { name: 'Fönster 2', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Höjd (mm)' }).last()).toHaveValue('50');
  await expect(page.getByRole('spinbutton', { name: 'Bredd (mm)' }).last()).toHaveValue('25');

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
