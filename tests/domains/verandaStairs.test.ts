import { describe, expect, it } from 'vitest';
import { transformPoint } from '../../src/core/geometry/matrix';
import { boundsOf } from '../../src/core/geometry/polygon';
import { vec3 } from '../../src/core/geometry/vector';
import type { Design } from '../../src/core/model/design';
import type { Part } from '../../src/core/model/part';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { STAIR_TREAD_DEPTH_MM } from '../../src/domains/gingerbread/objects/stairs/stairs';
import { POST_WIDTH_MM } from '../../src/domains/gingerbread/objects/veranda/verandaFrame';
import { measureEntranceWidth } from '../../src/domains/gingerbread/objects/veranda/verandaPlatform';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';
import { doorOn } from './openingFixtures';
import { VERANDA_PARAMS, verandaOn } from './verandaFixtures';

const THICKNESS_MM = 4;
const RISE_MM = 2 * THICKNESS_MM;

function evaluate(design: Design) {
  return evaluateDesign(design, gingerbreadDomain, (key) => key);
}

function errorsFor(design: Design, instanceId: string): string[] {
  return evaluate(design)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

function partById(parts: readonly Part[], id: string): Part {
  const part = parts.find((candidate) => candidate.id === id);
  if (!part) throw new Error(`Delen ${id} saknas`);
  return part;
}

/** Delens hörn i världen genom hela tjockleken. */
function worldCorners(part: Part) {
  return part.outline.flatMap((point) => [0, part.thickness].map((z) => transformPoint(part.transform, vec3(point.x, point.y, z))));
}

function heightRange(part: Part): { bottom: number; top: number } {
  const heights = worldCorners(part).map((corner) => corner.y);
  return { bottom: Math.min(...heights), top: Math.max(...heights) };
}

describe('trappsteg på verandan', () => {
  it('har ingen trappa och inget golv från början', () => {
    const { parts } = evaluate(designWithExtensions(verandaOn('side-right')));
    expect(parts.filter((part) => part.id.startsWith('V1/stair') || part.id === 'V1/floor')).toEqual([]);
  });

  it('står på en upphöjning lika hög som trappan, med höjden mätt från golvet', () => {
    const flat = evaluate(designWithExtensions(verandaOn('side-right'))).parts;
    const { parts, violations } = evaluate(designWithExtensions(verandaOn('side-right', { stairSteps: 3 })));
    expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
    const floorHeight = 3 * RISE_MM;
    const floor = partById(parts, 'V1/floor');
    expect(floor.labelKey).toBe('part.verandaFloor');
    expect(heightRange(floor)).toEqual({ bottom: expect.closeTo(floorHeight - THICKNESS_MM), top: expect.closeTo(floorHeight) });
    // Golvet ligger innanför sidorna och framsidan.
    const floorBounds = boundsOf(floor.outline);
    expect(floorBounds.maxX - floorBounds.minX).toBeCloseTo(VERANDA_PARAMS.width - 2 * THICKNESS_MM);
    expect(floorBounds.maxY - floorBounds.minY).toBeCloseTo(VERANDA_PARAMS.depth - THICKNESS_MM);
    // Taket och sidorna lyfts med upphöjningen, och sidorna går ner till fatet.
    expect(heightRange(partById(parts, 'V1/roof')).bottom).toBeCloseTo(heightRange(partById(flat, 'V1/roof')).bottom + floorHeight);
    expect(heightRange(partById(parts, 'V1/side-right')).bottom).toBeCloseTo(0);
  });

  it('har trappan framför ingången, lika bred som den', () => {
    const { parts } = evaluate(designWithExtensions(verandaOn('side-right', { stairSteps: 2, entranceWidth: 40 })));
    const treads = ['V1/stair-tread-1', 'V1/stair-tread-2'].map((id) => partById(parts, id));
    for (const tread of treads) {
      const bounds = boundsOf(tread.outline);
      expect(bounds.maxX - bounds.minX).toBeCloseTo(40);
      expect(bounds.maxY - bounds.minY).toBeCloseTo(STAIR_TREAD_DEPTH_MM);
    }
    expect(heightRange(partById(parts, 'V1/stair-tread-2')).top).toBeCloseTo(heightRange(partById(parts, 'V1/floor')).top);
    // Trappan står utanför framsidan, inte under verandan.
    const front = partById(parts, 'V1/gable-front');
    const sides = ['V1/stair-side-left', 'V1/stair-side-right'].map((id) => partById(parts, id));
    const frontOut = Math.max(...worldCorners(front).map((corner) => corner.x));
    for (const side of sides) expect(Math.min(...worldCorners(side).map((corner) => corner.x))).toBeCloseTo(frontOut);
  });

  it('har ingången öppen från golvet och framsidan hel under den', () => {
    const { parts } = evaluate(designWithExtensions(verandaOn('side-right', { stairSteps: 2 })));
    const front = partById(parts, 'V1/gable-front');
    expect(boundsOf(front.outline).minY).toBeCloseTo(0);
    // Ingången når inte fatet längre, så den är ett hål som börjar i golvets höjd.
    const entranceBottom = Math.min(...front.holes.map((hole) => boundsOf(hole).minY));
    expect(entranceBottom).toBeCloseTo(2 * RISE_MM);
  });

  it('har ett kristyrstreck runt sidorna i golvets höjd, bara på en upphöjning', () => {
    const atHeight = (parts: readonly Part[], id: string, height: number) =>
      (partById(parts, id).edgeBeadLines ?? []).filter((line) => Math.abs(line.start.y - height) < 1e-6 && Math.abs(line.end.y - height) < 1e-6);
    const raised = evaluate(designWithExtensions(verandaOn('side-right', { stairSteps: 2 }))).parts;
    for (const id of ['V1/gable-front', 'V1/side-left', 'V1/side-right']) {
      const [line] = atHeight(raised, id, 2 * RISE_MM);
      expect(line?.isJoinedToOutline).toBe(true);
    }
    const flat = evaluate(designWithExtensions(verandaOn('side-right'))).parts;
    expect(atHeight(flat, 'V1/gable-front', 0)).toEqual([]);
  });

  it('är lika bred som hela framsidan mellan hörnstolparna när den är för smal för fält bredvid ingången', () => {
    expect(measureEntranceWidth({ width: 60, entranceWidth: 30 })).toBeCloseTo(60 - 2 * POST_WIDTH_MM);
    expect(measureEntranceWidth({ width: 120, entranceWidth: 0 })).toBe(0);
  });

  it('har ingen trappa men golvet när framsidan saknar ingång', () => {
    const { parts } = evaluate(designWithExtensions(verandaOn('side-right', { stairSteps: 2, entranceWidth: 0 })));
    expect(parts.some((part) => part.id === 'V1/floor')).toBe(true);
    expect(parts.filter((part) => part.id.startsWith('V1/stair'))).toEqual([]);
  });

  it('säger till när trappan går in i något annat på golvet', () => {
    const designWith = (stairSteps: number) => {
      const host = extension('side-right', { ...EXTENSION_PARAMS, wallHeight: 80 }, -25);
      host.children = [{ ...verandaOn('side-left', { width: 50, depth: 50, wallHeight: 50 }, -10), id: 'S2:V2' }];
      return designWithExtensions(host, verandaOn('side-right', { width: 50, depth: 30, entranceWidth: 20, stairSteps }, 58));
    };
    expect(errorsFor(designWith(0), 'V1')).not.toContain('rule.verandaStairsMeetOther');
    expect(errorsFor(designWith(3), 'V1')).toContain('rule.verandaStairsMeetOther');
  });

  it('lyfter dörren bakom verandan till golvets höjd, utan egen trappa', () => {
    const design = designWithExtensions(verandaOn('side-right', { stairSteps: 3 }), doorOn('side-right', { width: 30, height: 50, stairSteps: 2 }));
    const { parts, violations } = evaluate(design);
    expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
    const floorHeight = 3 * RISE_MM;
    expect(heightRange(partById(parts, 'D1/leaf')).bottom).toBeCloseTo(floorHeight);
    expect(parts.filter((part) => part.id.startsWith('D1/stair'))).toEqual([]);
    const wall = partById(parts, 'S1/side-right');
    expect(Math.min(...wall.holes.map((hole) => boundsOf(hole).minY))).toBeCloseTo(floorHeight);
  });

  it('lyfter inte en dörr som står bredvid verandan', () => {
    const design = designWithExtensions(verandaOn('side-right', { width: 60, stairSteps: 3 }, -40), doorOn('side-right', { width: 30, height: 50 }, 50));
    const { parts } = evaluate(design);
    expect(heightRange(partById(parts, 'D1/leaf')).bottom).toBeCloseTo(0);
  });
});
