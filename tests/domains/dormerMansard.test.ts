import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import type { Vec3 } from '../../src/core/geometry/vector';
import { dot3, subtract3 } from '../../src/core/geometry/vector';
import type { Design, Instance } from '../../src/core/model/design';
import type { Socket } from '../../src/core/model/objectType';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { setParamWithinRules } from '../../src/core/rules/paramAdjustment';
import { proposeChild } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { dormerOn } from './dormerFixtures';
import { designWithExtensions, HOST_PARAMS } from './extensionFixtures';
import { partById, THICKNESS, worldCorners } from './roofFixtures';

const keyAsLabel = (key: string) => key;
/** Fixturens kupa, 40 × 20 mm, med mansardtak. */
const MANSARD = { roof: 'mansard' };
const DORMER_WIDTH_MM = 40;
const DORMER_WALL_HEIGHT_MM = 20;
const ROOF_PART_IDS = ['K1/roof-lower-right', 'K1/roof-lower-left', 'K1/roof-upper-right', 'K1/roof-upper-left'];

function errorKeys(design: Design, instanceId = 'K1'): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

function roofSocket(design: Design, socketId = 'roof-right'): Socket {
  const house = placeInstances(design, gingerbreadDomain).find((entry) => entry.instance.id === 'S1');
  const socket = house?.sockets.find((candidate) => candidate.id === socketId);
  if (!socket) throw new Error(`Saknar takfallet ${socketId}`);
  return socket;
}

function heightAboveRoof(socket: Socket, point: Vec3): number {
  const length = Math.hypot(socket.frame.normal.x, socket.frame.normal.y, socket.frame.normal.z);
  return dot3(subtract3(point, socket.frame.origin), socket.frame.normal) / length;
}

function windowIn(dormerId: string): Instance {
  return {
    id: `${dormerId}:F1`,
    type: 'gb.window',
    params: { width: 15, height: 15, sillHeight: 5 },
    attachment: { socketId: 'gable-front', u: 0, v: 0, rotationDegrees: 0 },
    children: [],
  };
}

describe('takkupa med mansardtak', () => {
  const design = designWithExtensions(dormerOn('roof-right', MANSARD));
  const parts = buildParts(design, gingerbreadDomain);
  const socket = roofSocket(design);

  it('har framvägg, två sidoväggar och nedre och övre takfall på var sida', () => {
    expect(parts.filter((part) => part.sourceInstanceId === 'K1').map((part) => [part.id, part.labelKey])).toEqual([
      ['K1/side-right', 'part.dormerSide'],
      ['K1/side-left', 'part.dormerSide'],
      ['K1/gable-front', 'part.dormerFront'],
      ['K1/roof-lower-right', 'part.dormerRoofLower'],
      ['K1/roof-lower-left', 'part.dormerRoofLower'],
      ['K1/roof-upper-right', 'part.dormerRoofUpper'],
      ['K1/roof-upper-left', 'part.dormerRoofUpper'],
    ]);
  });

  it('har en framvägg med mansardtakets brutna gavel, lika bred som kupan', () => {
    const front = partById(parts, 'K1/gable-front');
    const bounds = boundsOf(front.outline);
    expect(bounds.maxX - bounds.minX).toBeCloseTo(DORMER_WIDTH_MM);
    // Nocken mitt på och två brytpunkter på var sida under den.
    const ridge = front.outline.find((point) => point.y === bounds.maxY);
    expect(ridge?.x).toBeCloseTo(DORMER_WIDTH_MM / 2);
    const breaks = front.outline.filter((point) => point.y > bounds.minY + DORMER_WALL_HEIGHT_MM + 1 && point.y < bounds.maxY - 1);
    expect(breaks).toHaveLength(2);
  });

  it('lägger alla takfall ovanpå husets tak, klippta i vinkelrännor', () => {
    for (const id of ROOF_PART_IDS) {
      const heights = worldCorners(partById(parts, id)).map((corner) => heightAboveRoof(socket, corner));
      expect(Math.min(...heights)).toBeGreaterThan(-0.01);
      expect(Math.min(...heights)).toBeLessThan(0.01);
    }
  });

  it('går att bygga mitt på takfallet', () => {
    expect(errorKeys(design)).toEqual([]);
  });

  it('har ett hål i takfallet under sig', () => {
    expect(partById(parts, 'S1/roof-right').holes).toHaveLength(1);
  });
});

it('ger mansardtakets fält och en lutning på 45° när man väljer mansardtak på kupan', () => {
  const changed = setParamWithinRules(designWithExtensions(dormerOn('roof-right', { roofPitch: 30 })), gingerbreadDomain, {
    instanceId: 'K1',
    key: 'roof',
    value: 'mansard',
  });
  const dormer = changed.root.children[0]?.children[0];
  expect(dormer?.params).toMatchObject({ roof: 'mansard', roofPitch: 45 });
  expect(errorKeys(changed)).toEqual([]);
});

it('låter en ny kupa ärva mansardtaket från förra kupan', () => {
  const first = dormerOn('roof-right', { ...MANSARD, mansardLowerPitch: 65, mansardBreakHeight: 10 }, -50, 'S1:K1');
  const proposal = proposeChild(designWithExtensions(first), gingerbreadDomain, { parentId: 'S1', socketId: 'roof-right', objectTypeId: 'gb.dormer' });
  expect(proposal.violations).toEqual([]);
  expect(proposal.instance.params).toMatchObject({ roof: 'mansard', mansardLowerPitch: 65, mansardBreakHeight: 10 });
});

describe('takkupa med mansardtak i liv med väggen', () => {
  const design = designWithExtensions({ ...dormerOn('roof-right', { ...MANSARD, eaveDistance: 0 }), children: [windowIn('K1')] });
  const parts = buildParts(design, gingerbreadDomain);

  it('slår ihop den brutna framväggen med väggen under till en bit, med fönstret i', () => {
    expect(parts.find((part) => part.id === 'K1/gable-front')).toBeUndefined();
    const wall = partById(parts, 'S1/side-right');
    expect(wall.mergedPartIds).toContain('K1/gable-front');
    expect(wall.holes).toHaveLength(1);
    expect(boundsOf(wall.outline).maxY).toBeGreaterThan(HOST_PARAMS.wallHeight + DORMER_WALL_HEIGHT_MM - THICKNESS);
  });

  it('går att bygga', () => {
    expect(errorKeys(design)).toEqual([]);
    expect(errorKeys(design, 'K1:F1')).toEqual([]);
  });
});
