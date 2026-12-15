import { describe, expect, it } from 'vitest';
import { hasCanvasBufferChanged, MOVING_PIXEL_RATIO, movingPixelRatio } from '../../src/app/three/movingResolution';

describe('upplösningen medan vyn rör sig', () => {
  it('ritar färre bildpunkter på en Retina-skärm', () => {
    expect(movingPixelRatio(2)).toBe(MOVING_PIXEL_RATIO);
    expect(movingPixelRatio(3)).toBe(MOVING_PIXEL_RATIO);
  });

  it('gör inte en vanlig skärm suddigare', () => {
    expect(movingPixelRatio(1)).toBe(1);
    expect(movingPixelRatio(0.75)).toBe(0.75);
  });
});

describe('dukens bildbuffert', () => {
  const buffer = { width: 390, height: 522, pixelRatio: 2 };

  it('har ändrats när storleken eller upplösningen ändras, så att vyn ritas om direkt', () => {
    expect(hasCanvasBufferChanged(buffer, { ...buffer, height: 406 })).toBe(true);
    expect(hasCanvasBufferChanged(buffer, { ...buffer, width: 400 })).toBe(true);
    expect(hasCanvasBufferChanged(buffer, { ...buffer, pixelRatio: 1 })).toBe(true);
  });

  it('har inte ändrats när bara något annat i vyn ändras', () => {
    expect(hasCanvasBufferChanged(buffer, { ...buffer })).toBe(false);
  });
});
