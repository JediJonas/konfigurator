import { expect, test } from '@playwright/test';
import { openWall } from './panelSections';

/** Så stor andel av bilden ska skuggan på bordet ta; utan den är det bara några kantpunkter. */
const MIN_SHADOW_SHARE = 0.008;
/** Så stor andel av bilden ska det mörka golvet inne i huset ta, sett genom dörren. */
const MIN_INSIDE_FLOOR_SHARE = 0.008;
/** Golvet inne i huset som det syns i ljuset, och hur mycket en bildpunkt får skilja sig. */
const INSIDE_FLOOR_RGB = [78, 60, 45] as const;
const INSIDE_FLOOR_TOLERANCE = 12;

/**
 * Översiktsbilden i ritningen har det mörka golvet inne i huset och skuggan
 * på bordet, som 3D-vyn (ägarens önskan), men inte fatet eller bakgrunden.
 */
test('översiktsbilden har golvet inne i huset och skuggan utanpå', async ({ page }) => {
  await page.goto('/');
  await openWall(page, 'Vägg 1');
  await page
    .getByRole('button', { name: /^Lägg till dörr/ })
    .first()
    .click();
  await page.getByRole('tab', { name: 'Ritning' }).click();
  const firstPage = page.locator('.drawing-page img').first();
  await expect(firstPage).toBeVisible();
  const svg = decodeURIComponent(((await firstPage.getAttribute('src')) ?? '').split(',').slice(1).join(','));
  const pngUrl = /href="(data:image\/png;base64,[^"]+)"/.exec(svg)?.[1] ?? '';
  const shares = await page.evaluate(
    async ({ url, floor, tolerance }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) return { shadow: 0, insideFloor: 0 };
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let shadow = 0;
      let insideFloor = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const [red = 0, green = 0, blue = 0, alpha = 0] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
        // Skuggan är svart och halvgenomskinlig; golvet är ogenomskinligt och gråbrunt.
        if (alpha > 0 && alpha < 128 && Math.max(red, green, blue) < 40) shadow++;
        const isFloor = Math.abs(red - floor[0]) <= tolerance && Math.abs(green - floor[1]) <= tolerance && Math.abs(blue - floor[2]) <= tolerance;
        if (alpha === 255 && isFloor) insideFloor++;
      }
      const total = canvas.width * canvas.height;
      return { shadow: shadow / total, insideFloor: insideFloor / total };
    },
    { url: pngUrl, floor: INSIDE_FLOOR_RGB, tolerance: INSIDE_FLOOR_TOLERANCE },
  );
  expect(shares.shadow).toBeGreaterThan(MIN_SHADOW_SHARE);
  expect(shares.insideFloor).toBeGreaterThan(MIN_INSIDE_FLOOR_SHARE);
});
