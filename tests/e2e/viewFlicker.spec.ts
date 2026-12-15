import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { waitForViewToSettle } from './viewPixels';

/** Skärmens bildpunkter per CSS-pixel, som i en mobil; 3D-vyn ritar skarpt med så många. */
const SHARP_PIXEL_RATIO = 2;

interface BufferChange {
  width: number;
  cssWidth: number;
  /** Om duken var tom när uppgiften som ändrade den var slut, så att Safari kunde visa den tom. */
  wasLeftEmpty: boolean;
}

declare global {
  interface Window {
    viewBufferChanges: BufferChange[];
  }
}

/**
 * Skriver upp varje gång 3D-vyns duk får ny storlek eller upplösning, och om den
 * ritades om i samma uppgift. En duk som ändras töms, och ritas den först vid
 * nästa bild hinner Safari visa den tom, vilket syns som flimmer.
 */
async function recordViewBufferChanges(page: Page) {
  await page.addInitScript(() => {
    const changes: BufferChange[] = [];
    window.viewBufferChanges = changes;
    let pending: BufferChange | undefined;
    for (const key of ['width', 'height'] as const) {
      const property = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, key);
      if (!property?.set || !property.get) continue;
      const { get, set } = property;
      Object.defineProperty(HTMLCanvasElement.prototype, key, {
        get,
        set(this: HTMLCanvasElement, value: number) {
          set.call(this, value);
          // Höjden ändras direkt efter bredden; en ändrad höjd räknas bara om bredden stod still.
          if (!this.closest('.viewport') || (key === 'height' && pending)) return;
          const change: BufferChange = { width: this.width, cssWidth: this.clientWidth, wasLeftEmpty: false };
          pending = change;
          changes.push(change);
          queueMicrotask(() => {
            if (pending !== change) return;
            change.wasLeftEmpty = true;
            pending = undefined;
          });
        },
      });
    }
    for (const prototype of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
      for (const name of ['drawElements', 'drawArrays'] as const) {
        const draw = prototype[name] as (...args: unknown[]) => void;
        Object.defineProperty(prototype, name, {
          value(this: unknown, ...args: unknown[]) {
            pending = undefined;
            return draw.apply(this, args);
          },
        });
      }
    }
  });
}

function takeBufferChanges(page: Page): Promise<BufferChange[]> {
  return page.evaluate(() => window.viewBufferChanges.splice(0));
}

test.describe('3D-vyn i mobilen', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: SHARP_PIXEL_RATIO });

  test('ritar om direkt när arket fälls upp och ner, så att vyn inte blinkar', async ({ page }) => {
    await recordViewBufferChanges(page);
    await page.goto('/');
    await waitForViewToSettle(page);
    await takeBufferChanges(page);
    await page.getByRole('button', { name: 'Visa konfiguration' }).click();
    await expect.poll(async () => (await page.evaluate(() => window.viewBufferChanges.length)) > 0).toBe(true);
    await page.getByRole('button', { name: 'Dölj konfiguration' }).click();
    await waitForViewToSettle(page);
    const changes = await takeBufferChanges(page);
    expect(changes.length).toBeGreaterThan(1);
    expect(changes.filter((change) => change.wasLeftEmpty)).toEqual([]);
  });

  test('växlar inte till suddig vy när kameran glider in av sig själv', async ({ page }) => {
    await recordViewBufferChanges(page);
    await page.goto('/');
    await waitForViewToSettle(page);
    // Den första är när duken skapas, innan React Three Fiber har satt upplösningen.
    const changes = (await takeBufferChanges(page)).slice(1);
    expect(changes.filter((change) => change.width < change.cssWidth * SHARP_PIXEL_RATIO)).toEqual([]);
  });

  test('ritar suddigare medan man vrider och skarpt igen efteråt, utan tom duk', async ({ page }) => {
    await recordViewBufferChanges(page);
    await page.goto('/');
    await waitForViewToSettle(page);
    await takeBufferChanges(page);
    const canvas = page.locator('.viewport canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('3D-vyn syns inte');
    const cdp = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 10; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 8, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width / element.clientWidth)).toBe(SHARP_PIXEL_RATIO);
    const changes = await takeBufferChanges(page);
    expect(changes.map((change) => change.width / change.cssWidth)).toEqual([1, SHARP_PIXEL_RATIO]);
    expect(changes.filter((change) => change.wasLeftEmpty)).toEqual([]);
  });
});

test.describe('3D-vyn på en Retina-skärm', () => {
  test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: SHARP_PIXEL_RATIO });

  test('ritar suddigare medan man scrollar och skarpt igen efteråt', async ({ page }) => {
    await recordViewBufferChanges(page);
    await page.goto('/');
    await waitForViewToSettle(page);
    await takeBufferChanges(page);
    const canvas = page.locator('.viewport canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('3D-vyn syns inte');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width / element.clientWidth)).toBe(SHARP_PIXEL_RATIO);
    const changes = await takeBufferChanges(page);
    expect(changes.map((change) => change.width / change.cssWidth)).toEqual([1, SHARP_PIXEL_RATIO]);
    expect(changes.filter((change) => change.wasLeftEmpty)).toEqual([]);
  });
});
