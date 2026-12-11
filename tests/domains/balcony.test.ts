import { describe, expect, it } from 'vitest';
import { transformPoint } from '../../src/core/geometry/matrix';
import { vec3 } from '../../src/core/geometry/vector';
import type { Design, Instance } from '../../src/core/model/design';
import type { Part } from '../../src/core/model/part';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { addProposedChild } from '../../src/core/rules/addProposedChild';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { BALCONY_TYPE_ID } from '../../src/domains/gingerbread/objects/balcony/balcony';
import { buildBalconyParts } from '../../src/domains/gingerbread/objects/balcony/balconyParts';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';
import { designWithExtensions } from './extensionFixtures';
import { doorOn, windowOn } from './openingFixtures';
import { partById } from './roofFixtures';

const keyAsLabel = (key: string) => key;
const BALCONY_PARAMS = { width: 60, depth: 30, floorHeight: 70, railingHeight: 25 };
const THICKNESS = 4;

function balconyOn(socketId: string, params: Record<string, unknown> = {}, u = 0, id = 'B1'): Instance {
  return { id, type: BALCONY_TYPE_ID, params: { ...BALCONY_PARAMS, ...params }, attachment: { socketId, u, v: 0, rotationDegrees: 0 }, children: [] };
}

function errorKeys(design: Design, instanceId: string): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

/** Delens hörn i balkongens koordinater: x längs väggen, y uppåt och z utåt. */
function corners(part: Part): { x: number[]; y: number[]; z: number[] } {
  const points = part.outline.flatMap((point) => [0, part.thickness].map((depth) => transformPoint(part.transform, vec3(point.x, point.y, depth))));
  return { x: points.map((point) => point.x), y: points.map((point) => point.y), z: points.map((point) => point.z) };
}

function range(values: number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}

describe('balkong', () => {
  const parts = buildBalconyParts('B1', { ...BALCONY_PARAMS, thickness: THICKNESS });

  it('är bara ett golv och tre hela sidor, utan stolpar, stöd eller hål', () => {
    expect(parts.map((part) => [part.id, part.labelKey])).toEqual([
      ['B1/floor', 'part.balconyFloor'],
      ['B1/front', 'part.balconyFront'],
      ['B1/side-right', 'part.balconySide'],
      ['B1/side-left', 'part.balconySide'],
    ]);
    expect(parts.every((part) => part.holes.length === 0 && part.outline.length === 4)).toBe(true);
  });

  it('har golvets ovansida i golvets höjd och sidorna från golvets underkant till räckets höjd', () => {
    const floor = corners(partById(parts, 'B1/floor'));
    expect(range(floor.y)).toEqual([66, 70]);
    expect(range(floor.x)).toEqual([-26, 26]);
    expect(range(floor.z)).toEqual([0, 26]);
    for (const id of ['B1/front', 'B1/side-right', 'B1/side-left']) expect(range(corners(partById(parts, id)).y)).toEqual([66, 95]);
  });

  it('har framsidan ända ut och sidorna mellan den och väggen, utan att delarna går in i varandra', () => {
    const front = corners(partById(parts, 'B1/front'));
    expect(range(front.x)).toEqual([-30, 30]);
    expect(range(front.z)).toEqual([26, 30]);
    expect(range(corners(partById(parts, 'B1/side-right')).x)).toEqual([26, 30]);
    expect(range(corners(partById(parts, 'B1/side-left')).x)).toEqual([-30, -26]);
    expect(range(corners(partById(parts, 'B1/side-left')).z)).toEqual([0, 26]);
  });

  it('tar inget hål i väggen och klarar reglerna mitt på en vägg', () => {
    const design = designWithExtensions(balconyOn('side-right'));
    const without = buildParts(designWithExtensions(), gingerbreadDomain);
    const wall = partById(buildParts(design, gingerbreadDomain), 'S1/side-right');
    expect(wall.holes).toEqual([]);
    expect(wall.outline).toEqual(partById(without, 'S1/side-right').outline);
    expect(errorKeys(design, 'B1')).toEqual([]);
  });

  it('får ha golvet 5 mm över fatet', () => {
    const design = designWithExtensions(balconyOn('side-right', { floorHeight: 5 }));
    expect(errorKeys(design, 'B1')).toEqual([]);
  });

  it('får ha ett fönster mellan sidorna ovanför golvet, men inte för nära golvet', () => {
    expect(errorKeys(designWithExtensions(windowOn('side-right', { sillHeight: 75 }), balconyOn('side-right', {}, 0, 'B1')), 'B1')).toEqual([]);
    expect(errorKeys(designWithExtensions(windowOn('side-right', { sillHeight: 72 }), balconyOn('side-right', {}, 0, 'B1')), 'B1')).toEqual([
      'rule.balconyOnWall',
    ]);
  });

  it('kan inte sitta över en dörr eller gå upp över väggen', () => {
    expect(errorKeys(designWithExtensions(doorOn('side-right'), balconyOn('side-right', { floorHeight: 40 })), 'B1')).toContain('rule.balconyOnWall');
    expect(errorKeys(designWithExtensions(balconyOn('side-right', { floorHeight: 300 })), 'B1')).toContain('rule.balconyFitsWall');
  });
});

describe('ny balkong', () => {
  it('hamnar mitt under fönstret på väggen, med golvet en kant under fönstret', () => {
    let design = simpleHousePreset.create();
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: BALCONY_TYPE_ID });
    const house = design.root.children[0];
    const window = house?.children.find((child) => child.type === 'gb.window');
    const balcony = house?.children.find((child) => child.type === BALCONY_TYPE_ID);
    expect(balcony?.id).toBe('S1:B1');
    expect(balcony?.attachment?.u).toBe(window?.attachment?.u);
    expect(balcony?.params.floorHeight).toBe(Number(window?.params.sillHeight) - 5);
    expect(errorKeys(design, 'S1:B1')).toEqual([]);
    expect(errorKeys(design, window?.id ?? '')).toEqual([]);
  });

  it('föreslås en bit upp på en tom vägg', () => {
    const design = addProposedChild(simpleHousePreset.create(), gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: BALCONY_TYPE_ID });
    const balcony = design.root.children[0]?.children.find((child) => child.type === BALCONY_TYPE_ID);
    expect(balcony?.params).toMatchObject({ width: 60, depth: 30, floorHeight: 55, railingHeight: 25 });
    expect(errorKeys(design, 'S1:B1')).toEqual([]);
  });
});
