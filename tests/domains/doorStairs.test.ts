import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/core/model/design';
import { transformPoint } from '../../src/core/geometry/matrix';
import { boundsOf } from '../../src/core/geometry/polygon';
import { vec3 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { proposeChild } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { STAIR_SIDE_MARGIN_MM, STAIR_TREAD_DEPTH_MM } from '../../src/domains/gingerbread/objects/stairs/stairs';
import { designWithExtensions, extension } from './extensionFixtures';
import { doorOn } from './openingFixtures';

const THICKNESS_MM = 4;

function evaluate(design: Design) {
  return evaluateDesign(design, gingerbreadDomain, (key) => key);
}

function errorsFor(design: Design, instanceId: string): string[] {
  return evaluate(design)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

/** Delens höjd i världen, lägst och högst, genom hela tjockleken. */
function heightRange(part: Part): { bottom: number; top: number } {
  const heights = part.outline.flatMap((point) => [0, part.thickness].map((z) => transformPoint(part.transform, vec3(point.x, point.y, z)).y));
  return { bottom: Math.min(...heights), top: Math.max(...heights) };
}

describe('trappa under dörren', () => {
  it('har ingen trappa från början, och dörren går ner till golvet', () => {
    const { parts } = evaluate(designWithExtensions(doorOn('side-right')));
    expect(parts.filter((part) => part.id.startsWith('D1/stair'))).toEqual([]);
    expect(heightRange(parts.find((part) => part.id === 'D1/leaf') as Part).bottom).toBeCloseTo(0);
  });

  it('staplar en platta per steg, den understa djupast, och lyfter dörren till översta steget', () => {
    const design = designWithExtensions(doorOn('side-right', { width: 35, stairSteps: 3 }));
    const { parts, violations } = evaluate(design);
    expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
    const steps = ['D1/stair-1', 'D1/stair-2', 'D1/stair-3'].map((id) => parts.find((part) => part.id === id) as Part);
    steps.forEach((step, index) => {
      const bounds = boundsOf(step.outline);
      expect(bounds.maxX - bounds.minX).toBeCloseTo(35 + 2 * STAIR_SIDE_MARGIN_MM);
      expect(bounds.maxY - bounds.minY).toBeCloseTo((3 - index) * STAIR_TREAD_DEPTH_MM);
      expect(heightRange(step)).toEqual({ bottom: expect.closeTo(index * THICKNESS_MM), top: expect.closeTo((index + 1) * THICKNESS_MM) });
      expect(step.labelKey).toBe(`part.stairStep${index + 1}`);
    });
    expect(heightRange(parts.find((part) => part.id === 'D1/leaf') as Part).bottom).toBeCloseTo(3 * THICKNESS_MM);
  });

  it('låter väggen under tröskeln stå kvar, så att dörren blir ett hål i väggen', () => {
    const { parts } = evaluate(designWithExtensions(doorOn('side-right', { stairSteps: 2 })));
    const wall = parts.find((part) => part.id === 'S1/side-right') as Part;
    expect(wall.holes).toHaveLength(1);
    expect(boundsOf(wall.holes[0] ?? []).minY).toBeCloseTo(2 * THICKNESS_MM);
  });

  it('går inte in i en tillbyggnad bredvid dörren', () => {
    // Tillbyggnaden går 40 mm åt varje håll; trappan är 30 mm bred och dörren 20 mm.
    const near = designWithExtensions(extension('side-right'), doorOn('side-right', { width: 20, stairSteps: 3 }, 52));
    expect(errorsFor(near, 'D1')).toEqual(['rule.stairsMeetOther']);
    const apart = designWithExtensions(extension('side-right'), doorOn('side-right', { width: 20, stairSteps: 3 }, 56));
    expect(errorsFor(apart, 'D1')).toEqual([]);
    const withoutStairs = designWithExtensions(extension('side-right'), doorOn('side-right', { width: 20 }, 52));
    expect(errorsFor(withoutStairs, 'D1')).toEqual([]);
  });

  it('föreslår ett första fönster som slutar i dörrens överkant ovanför trappan', () => {
    const design = designWithExtensions(doorOn('gable-front', { height: 62, stairSteps: 2 }));
    const window = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    expect(window.violations).toEqual([]);
    expect(Number(window.instance.params.sillHeight) + Number(window.instance.params.height)).toBe(70);
  });
});
