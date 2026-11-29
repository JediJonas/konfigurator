import { describe, expect, it } from 'vitest';
import { growConvexHull } from '../../src/core/geometry/hull';
import { vec2 } from '../../src/core/geometry/vector';

describe('growConvexHull', () => {
  const square = [vec2(0, 0), vec2(10, 0), vec2(10, 10), vec2(0, 10)];

  it('flyttar vågräta och lodräta kanter exakt avståndet', () => {
    const grown = growConvexHull(square, 5);
    expect(Math.min(...grown.map((point) => point.x))).toBeCloseTo(-5);
    expect(Math.max(...grown.map((point) => point.y))).toBeCloseTo(15);
  });

  it('rundar hörnen, så att inget ligger längre än avståndet från formen', () => {
    const grown = growConvexHull(square, 5);
    const farthestCorner = Math.max(...grown.map((point) => Math.hypot(Math.max(point.x - 10, 0), Math.max(point.y - 10, 0))));
    expect(farthestCorner).toBeLessThanOrEqual(5 + 1e-9);
    expect(farthestCorner).toBeGreaterThan(4.9);
  });
});
