import { describe, expect, it } from 'vitest';
import { convexHull, growConvexHull } from '../../src/core/geometry/hull';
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

  it('ger samma hölje som när cirkeln läggs runt varje punkt, även inre punkter och punkter på en kant', () => {
    const arch = Array.from({ length: 17 }, (_, index) => vec2(20 * Math.cos((Math.PI * index) / 16), 30 + 20 * Math.sin((Math.PI * index) / 16)));
    const points = [...arch, vec2(-20, 0), vec2(0, 0), vec2(20, 0), vec2(5, 10), vec2(-3, 25)];
    const circle = Array.from({ length: 32 }, (_, index) => vec2(4 * Math.cos((2 * Math.PI * index) / 32), 4 * Math.sin((2 * Math.PI * index) / 32)));
    const aroundEveryPoint = convexHull(points.flatMap((point) => circle.map((offset) => vec2(point.x + offset.x, point.y + offset.y))));
    expect(growConvexHull(points, 4)).toEqual(aroundEveryPoint);
  });
});
