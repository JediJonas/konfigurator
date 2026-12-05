import { expect, test } from '@playwright/test';

// Under arket och bakom Safaris verktygsfält syns sidans bakgrund, så den ska ha arkets färg (ägarens önskan).
for (const colorScheme of ['light', 'dark'] as const) {
  test(`sidans bakgrund i mobilen har arkets färg (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 699 });
    await page.goto('/');
    const panel = page.locator('.panel');
    await expect(panel).toBeVisible();
    const panelColor = await panel.evaluate((element) => getComputedStyle(element).backgroundColor);
    const toolbarColor = await page.locator('.toolbar').evaluate((element) => getComputedStyle(element).backgroundColor);
    const pageColors = await page.evaluate(() => [
      getComputedStyle(document.documentElement).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
    expect(pageColors).toEqual([panelColor, panelColor]);
    expect(toolbarColor).toBe(panelColor);
  });
}
