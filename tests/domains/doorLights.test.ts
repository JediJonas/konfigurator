import { describe, expect, it } from 'vitest';
import { invertRigidMatrix, transformPoint } from '../../src/core/geometry/matrix';
import { boundsOf } from '../../src/core/geometry/polygon';
import { vec3 } from '../../src/core/geometry/vector';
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
  it('har ett sidoljus på varje sida och ett överljus över hela bredden, med 5 mm vägg mot dörren', () => {
    const parts = buildParts(designWithExtensions(doorOn('gable-front', WITH_LIGHTS)), gingerbreadDomain);
    const wall = partById(parts, 'S1/gable-front');
    const middle = middleOf(wall);
    const lights = wall.holes.map(boundsOf).map((bounds) => ({ ...bounds, minX: bounds.minX - middle, maxX: bounds.maxX - middle }));
    lights.sort((a, b) => a.minX - b.minX || a.minY - b.minY);
    expect(lights).toHaveLength(3);
    const [left, transom, right] = lights;
    // Dörren är 35 mm bred och 60 mm hög; ljusen är 10 mm med 5 mm vägg innanför.
    expect([left?.minX, left?.maxX, left?.minY, left?.maxY]).toEqual([-32.5, -22.5, 5, 60].map((value) => expect.closeTo(value)));
    expect([right?.minX, right?.maxX]).toEqual([22.5, 32.5].map((value) => expect.closeTo(value)));
    expect([transom?.minX, transom?.maxX, transom?.minY, transom?.maxY]).toEqual([-32.5, 32.5, 65, 75].map((value) => expect.closeTo(value)));
  });

  it('har ett dörrblad som sitter stängt i väggens tjocklek', () => {
    const parts = buildParts(designWithExtensions(doorOn('gable-front', WITH_LIGHTS)), gingerbreadDomain);
    const wall = partById(parts, 'S1/gable-front');
    const leaf = partById(parts, 'D1/leaf');
    const toWall = invertRigidMatrix(wall.transform);
    const corners = [0, leaf.thickness].flatMap((z) =>
      leaf.outline.map((point) => transformPoint(toWall, transformPoint(leaf.transform, vec3(point.x, point.y, z)))),
    );
    for (const corner of corners) {
      expect(corner.z).toBeGreaterThan(-0.01);
      expect(corner.z).toBeLessThan(wall.thickness + 0.01);
    }
    const middle = middleOf(wall);
    expect(Math.min(...corners.map((corner) => corner.x - middle))).toBeCloseTo(-17.5);
    expect(Math.max(...corners.map((corner) => corner.x - middle))).toBeCloseTo(17.5);
  });

  it('följer bågen ovanför en dörr med rundbåge', () => {
    const lights = listDoorLights({ shape: 'arch', width: 30, height: 60, bottom: 0 }, 10);
    expect(lights).toHaveLength(3);
    const transom = lights.map(boundsOf).find((bounds) => bounds.minX < 0 && bounds.maxX > 0);
    // Bågen börjar 15 mm under dörrens överkant; överljuset börjar 5 mm ovanför det och når 15 mm över dörren.
    expect(transom?.minY).toBeCloseTo(50);
    expect(transom?.maxY).toBeCloseTo(75);
  });

  it('räknar överljuset till dörrens överkant, så att fönstren linjerar med det', () => {
    expect(doorHeadHeight({ height: 60, stairSteps: 0, kind: 'withLights', lightWidth: 10 }, 5)).toBe(75);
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
