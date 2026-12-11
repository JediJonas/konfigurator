import { describe, expect, it } from 'vitest';
import { identityMatrix } from '../../src/core/geometry/matrix';
import { vec2, vec3 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';
import { applyModifiers } from '../../src/core/pipeline/applyModifiers';

const PLATE: Part = {
  id: 'P',
  sourceInstanceId: 'P',
  labelKey: 'P',
  outline: [vec2(0, 0), vec2(30, 0), vec2(30, 20), vec2(0, 20)],
  holes: [],
  thickness: 4,
  transform: identityMatrix(),
  buildStep: 0,
};

/** Ett band tvärs över plattan, 10 mm brett, som delar den i en vänster och en höger bit. */
const ACROSS = [vec3(5, -5, 0), vec3(15, -5, 0), vec3(15, 25, 0), vec3(5, 25, 0)];

describe('påverkan som delar en del', () => {
  it('läggs inte på och rapporteras när delen inte får delas', () => {
    const result = applyModifiers([PLATE], [{ sourceInstanceId: 'K1', modifier: { kind: 'removeRegion', targetPartId: 'P', region: ACROSS } }]);
    expect(result.failedInstanceIds).toEqual(['K1']);
    expect(result.parts.map((part) => part.id)).toEqual(['P']);
  });

  it('ger bitar där den största behåller id:t när delen får delas', () => {
    const result = applyModifiers(
      [PLATE],
      [{ sourceInstanceId: 'K1', modifier: { kind: 'removeRegion', targetPartId: 'P', region: ACROSS, mayDivide: true } }],
    );
    expect(result.failedInstanceIds).toEqual([]);
    expect(result.parts.map((part) => part.id)).toEqual(['P', 'P~2']);
  });

  it('lägger nästa påverkan på delen på alla dess bitar', () => {
    const hole = [vec3(20, 5, 0), vec3(25, 5, 0), vec3(25, 10, 0), vec3(20, 10, 0)];
    const result = applyModifiers(
      [PLATE],
      [
        { sourceInstanceId: 'K1', modifier: { kind: 'removeRegion', targetPartId: 'P', region: ACROSS, mayDivide: true } },
        { sourceInstanceId: 'K2', modifier: { kind: 'removeRegion', targetPartId: 'P', region: hole } },
      ],
    );
    expect(result.failedInstanceIds).toEqual([]);
    expect(result.parts.map((part) => part.holes.length)).toEqual([1, 0]);
  });
});
