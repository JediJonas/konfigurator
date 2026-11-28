import { describe, expect, it } from 'vitest';
import { dropCoveredLines } from '../../src/core/geometry/dropCoveredLines';
import { vec3 } from '../../src/core/geometry/vector';

describe('dropCoveredLines', () => {
  it('tar bort en sträcka som går intill en parallell kant och lämnar resten som en egen linje', () => {
    const hole = [[vec3(0, 0, 0), vec3(0, 50, 0)]];
    const leaf = [[vec3(1.6, 0, 1), vec3(1.6, 50, 1), vec3(30, 45, 10)]];
    const result = dropCoveredLines(leaf, hole, 3.7);
    expect(result).toHaveLength(1);
    expect(result[0]).toHaveLength(2);
    expect(result[0]?.[1]).toEqual(vec3(30, 45, 10));
    // Hålets rand slutar vid y = 50, så början av resten kortas inte bort från den delen som ligger bortom den.
    expect(result[0]?.[0]?.x).toBeGreaterThanOrEqual(1.6);
  });

  it('lämnar en parallell sträcka som ligger längre bort eller bara delvis täcks', () => {
    const hole = [[vec3(0, 0, 0), vec3(0, 20, 0)]];
    expect(dropCoveredLines([[vec3(10, 0, 0), vec3(10, 20, 0)]], hole, 3.7)).toHaveLength(1);
    expect(dropCoveredLines([[vec3(1, 0, 0), vec3(1, 40, 0)]], hole, 3.7)).toHaveLength(1);
  });

  it('lämnar en sträcka som korsar kanten', () => {
    const hole = [[vec3(0, 0, 0), vec3(0, 50, 0)]];
    expect(dropCoveredLines([[vec3(0, 0, 0), vec3(30, 10, 0)]], hole, 3.7)).toHaveLength(1);
  });
});

describe('dropCoveredLines: ändar', () => {
  it('kortar början av en sträcka som går ut från den täckande kanten tills strängarna bara rör vid varandra', () => {
    const hole = [[vec3(0, 0, 0), vec3(0, 50, 0)]];
    // Bladets överkant går ut från hålets rand i 45°.
    const leaf = [[vec3(0, 50, 0), vec3(20, 50, 20)]];
    const [trimmed] = dropCoveredLines(leaf, hole, 3.7, 2.5);
    expect(trimmed?.[0]?.x).toBeGreaterThan(0);
    // Kortas bara tills den ligger närmare än 2,5 mm, inte hela vägen ut till 3,7 mm.
    expect(Math.hypot(trimmed?.[0]?.x ?? 0, trimmed?.[0]?.z ?? 0)).toBeGreaterThanOrEqual(2.5 * 0.99);
    expect(Math.hypot(trimmed?.[0]?.x ?? 0, trimmed?.[0]?.z ?? 0)).toBeLessThan(3.2);
    expect(trimmed?.[1]).toEqual(leaf[0]?.[1]);
  });
});
