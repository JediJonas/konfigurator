import type { Page } from '@playwright/test';

/** Laddar ner ritningen under fliken Ritning, där knappen finns (ägarens val), och går tillbaka till Bygg. */
export async function downloadDrawing(page: Page) {
  await page.getByRole('tab', { name: 'Ritning' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Ladda ner ritning (PDF)' }).click()]);
  await page.getByRole('tab', { name: 'Bygg' }).click();
  return download;
}
