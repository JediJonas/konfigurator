import { describe, expect, it } from 'vitest';
import { isInsideAt, splitAlongInsideRegions } from '../../src/app/three/insideShading';
import { vec2 } from '../../src/core/geometry/vector';

const square = (minX: number, minY: number, maxX: number, maxY: number) => [vec2(minX, minY), vec2(maxX, minY), vec2(maxX, maxY), vec2(minX, maxY)];

describe('skuggning av insidan på en sammanslagen vägg', () => {
  // En gavel 0–100 mm hög och ett torn ovanför den i mitten, 40–60 mm brett och 200 mm högt.
  const regions = { atZero: [square(0, 0, 100, 100)], atThickness: [square(40, 0, 60, 200)] };

  it('delar formen längs områdenas gränser', () => {
    const wall = { outline: [vec2(0, 0), vec2(100, 0), vec2(100, 100), vec2(60, 100), vec2(60, 200), vec2(40, 200), vec2(40, 100), vec2(0, 100)], holes: [] };
    // Gaveln på var sida om tornet, tornet i gaveln och tornet ovanför gaveln.
    expect(splitAlongInsideRegions(wall, regions)).toHaveLength(4);
    expect(splitAlongInsideRegions(wall, undefined)).toEqual([wall]);
  });

  it('skuggar tornets vägg ovanför gaveln bara på tornets sida (ägarens fråga om den mörka baksidan)', () => {
    expect(isInsideAt(regions, 'atZero', 50, 150)).toBe(false);
    expect(isInsideAt(regions, 'atThickness', 50, 150)).toBe(true);
    expect(isInsideAt(regions, 'atZero', 20, 50)).toBe(true);
    expect(isInsideAt(regions, 'atThickness', 20, 50)).toBe(false);
  });
});
