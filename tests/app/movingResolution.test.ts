import { describe, expect, it } from 'vitest';
import { MOVING_PIXEL_RATIO, movingPixelRatio } from '../../src/app/three/movingResolution';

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
