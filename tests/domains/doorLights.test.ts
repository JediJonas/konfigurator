import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import type { Part } from '../../src/core/model/part';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { listViolations } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { doorHeadHeight } from '../../src/domains/gingerbread/objects/openings/door';
import { listDoorLights } from '../../src/domains/gingerbread/objects/openings/doorLights';
import { designWithExtensions } from './extensionFixtures';
import { doorOn } from './openingFixtures';
import { partById } from './roofFixtures';

const WITH_LIGHTS = { kind: 'withLights', width: 35, height: 60, lightWidth: 10 };

/** Väggens mitt längs x, där dörren sitter. */
function middleOf(wall: Part): number {
  const xs = wall.outline.map((point) => point.x);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

describe('dörr med sidoljus och överljus', () => {
  it('har ett enda fönster på båda sidor och ovanför, kant i kant med dörren', () => {
    const parts = buildParts(designWithExtensions(doorOn('gable-front', WITH_LIGHTS)), gingerbreadDomain);
    const wall = partById(parts, 'S1/gable-front');
    const middle = middleOf(wall);
    expect(wall.holes).toHaveLength(1);
    const bounds = boundsOf(wall.holes[0] ?? []);
    // Dörren är 35 mm bred och 60 mm hög och fönstren 10 mm, med 10 mm vägg under dem.
    expect([bounds.minX - middle, bounds.maxX - middle, bounds.minY, bounds.maxY]).toEqual([-27.5, 27.5, 10, 70].map((value) => expect.closeTo(value)));
    // Dörrens hörn ligger på hålets kant.
    const hole = wall.holes[0] ?? [];
    for (const [x, y] of [
      [-17.5, 60],
      [17.5, 60],
    ] as const)
      expect(hole.some((point) => Math.abs(point.x - middle - x) < 0.01 && Math.abs(point.y - y) < 0.01)).toBe(true);
  });

  it('skär inte ut dörren och har inget dörrblad', () => {
    const parts = buildParts(designWithExtensions(doorOn('gable-front', WITH_LIGHTS)), gingerbreadDomain);
    const wall = partById(parts, 'S1/gable-front');
    // Väggens nederkant är hel: utan hål för dörren är konturen bara gavelns hörn.
    expect(wall.outline.filter((point) => Math.abs(point.y) < 0.01)).toHaveLength(2);
    expect(parts.some((part) => part.sourceInstanceId === 'D1')).toBe(false);
  });

  it('följer bågen ovanför en dörr med rundbåge', () => {
    const lights = listDoorLights({ shape: 'arch', width: 30, height: 60, bottom: 0 }, 10);
    expect(lights).toHaveLength(1);
    expect(boundsOf(lights[0] ?? []).maxY).toBeCloseTo(70);
  });

  it('har alltid minst 10 mm vägg under sig och går ner till dörrens nederkant när den står högre', () => {
    const raised = listDoorLights({ shape: 'rect', width: 30, height: 60, bottom: 10 }, 10);
    expect(boundsOf(raised[0] ?? []).minY).toBeCloseTo(10);
    const low = listDoorLights({ shape: 'rect', width: 30, height: 60, bottom: 8 }, 10);
    expect(boundsOf(low[0] ?? []).minY).toBeCloseTo(10);
    const onFloor = listDoorLights({ shape: 'rect', width: 30, height: 60, bottom: 0 }, 10);
    expect(boundsOf(onFloor[0] ?? []).minY).toBeCloseTo(10);
  });

  it('räknar överljuset till dörrens överkant, så att fönstren linjerar med det', () => {
    expect(doorHeadHeight({ height: 60, stairSteps: 0, kind: 'withLights', lightWidth: 10 }, 5)).toBe(70);
    expect(doorHeadHeight({ height: 60, stairSteps: 0, kind: 'single', lightWidth: 10 }, 5)).toBe(60);
  });

  it('behöver hel vägg runt ljusen, inte bara runt dörren', () => {
    const design = designWithExtensions(doorOn('gable-front', { ...WITH_LIGHTS, lightWidth: 50, width: 60 }));
    const violations = listViolations(design, gingerbreadDomain, (key) => key);
    expect(violations.some((violation) => violation.message === 'rule.doorOnWall')).toBe(true);
    const narrow = listViolations(designWithExtensions(doorOn('gable-front', WITH_LIGHTS)), gingerbreadDomain, (key) => key);
    expect(narrow.some((violation) => violation.message === 'rule.doorOnWall')).toBe(false);
  });
});
