import { describe, expect, it } from 'vitest';
import { growPolygon } from '../../src/core/geometry/growPolygon';
import { vec2 } from '../../src/core/geometry/vector';

describe('growPolygon', () => {
  it('flyttar kanterna ut åt alla håll, oavsett riktning på punkterna', () => {
    const square = [vec2(0, 0), vec2(10, 0), vec2(10, 10), vec2(0, 10)];
    const expected = [vec2(-2, -2), vec2(12, -2), vec2(12, 12), vec2(-2, 12)];
    expect(growPolygon(square, 2)).toEqual(expected);
    expect(growPolygon([...square].reverse(), 2)).toEqual([...expected].reverse());
  });

  it('förminskar polygonen när avståndet är negativt', () => {
    const square = [vec2(0, 0), vec2(10, 0), vec2(10, 10), vec2(0, 10)];
    expect(growPolygon(square, -2)).toEqual([vec2(2, 2), vec2(8, 2), vec2(8, 8), vec2(2, 8)]);
  });

  it('tar bort hörnet före en kant som skjuts förbi när ett spetsigt hörn krymps, så att konturen inte får en tagg', () => {
    // Ett spetsigt övre hörn, som en fönsterlucka med överkanten sned nedåt åt ena hållet.
    const pointed = [vec2(10, 0), vec2(2, 17), vec2(0, 20), vec2(0, 0)];
    const shrunk = growPolygon(pointed, -1.6);
    expect(shrunk).toHaveLength(3);
    // Inga kanter går åt motsatt håll mot sina kanter.
    shrunk.forEach((point, index) => {
      const next = shrunk[(index + 1) % shrunk.length] ?? point;
      expect(Math.hypot(next.x - point.x, next.y - point.y)).toBeGreaterThan(1);
    });
  });
});
