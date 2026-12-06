import { describe, expect, it } from 'vitest';
import { transformPoint } from '../../src/core/geometry/matrix';
import type { Vec3 } from '../../src/core/geometry/vector';
import { dot3, subtract3, vec3 } from '../../src/core/geometry/vector';
import type { Design, Instance } from '../../src/core/model/design';
import type { Socket } from '../../src/core/model/objectType';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { addProposedChild } from '../../src/core/rules/addProposedChild';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { ROOF_WINDOW_TYPE_ID } from '../../src/domains/gingerbread/objects/roofWindow/roofWindow';
import { chimneyOn } from './chimneyFixtures';
import { dormerOn } from './dormerFixtures';
import { designWithExtensions } from './extensionFixtures';
import { partById } from './roofFixtures';

const keyAsLabel = (key: string) => key;
const ROOF_WINDOW_PARAMS = { eaveDistance: 40, width: 25, height: 30 };

function roofWindowOn(socketId: string, params: Record<string, unknown> = {}, u = 0, id = 'TF1'): Instance {
  return { id, type: ROOF_WINDOW_TYPE_ID, params: { ...ROOF_WINDOW_PARAMS, ...params }, attachment: { socketId, u, v: 0, rotationDegrees: 0 }, children: [] };
}

function roofSocket(design: Design, socketId: string): Socket {
  const socket = placeInstances(design, gingerbreadDomain)
    .find((entry) => entry.instance.id === 'S1')
    ?.sockets.find((candidate) => candidate.id === socketId);
  if (!socket) throw new Error(`Saknar takfallet ${socketId}`);
  return socket;
}

function errorKeys(design: Design, instanceId = 'TF1'): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

/** Avståndet uppför takfallet från takfoten, mätt längs lutningen. */
function upSlopeDistance(socket: Socket, point: Vec3): number {
  const { u, normal, origin } = socket.frame;
  const up = vec3(u.y * normal.z - u.z * normal.y, u.z * normal.x - u.x * normal.z, u.x * normal.y - u.y * normal.x);
  const length = Math.hypot(up.x, up.y, up.z);
  return dot3(subtract3(point, origin), up) / length;
}

describe('takfönster', () => {
  const design = designWithExtensions(roofWindowOn('roof-right'));
  const parts = buildParts(design, gingerbreadDomain);

  it('tar ett hål i takfallet och har inga egna delar', () => {
    expect(parts.filter((part) => part.sourceInstanceId === 'TF1')).toEqual([]);
    expect(partById(parts, 'S1/roof-right').holes).toHaveLength(1);
    expect(partById(parts, 'S1/roof-left').holes).toEqual([]);
  });

  it('har hålet så långt uppför takfallet som avståndet från takfoten, och så högt som fönstret längs lutningen', () => {
    const socket = roofSocket(design, 'roof-right');
    const roof = partById(parts, 'S1/roof-right');
    const distances = (roof.holes[0] ?? []).map((point) => upSlopeDistance(socket, transformPoint(roof.transform, vec3(point.x, point.y, roof.thickness))));
    expect(Math.min(...distances)).toBeCloseTo(40, 0);
    expect(Math.max(...distances) - Math.min(...distances)).toBeCloseTo(30, 0);
  });

  it('klarar reglerna mitt på takfallet', () => {
    expect(errorKeys(design)).toEqual([]);
  });

  it('får spröjs, som blir kvar av taket', () => {
    const withMullions = buildParts(designWithExtensions(roofWindowOn('roof-right', { mullions: 'four' })), gingerbreadDomain);
    expect(partById(withMullions, 'S1/roof-right').holes).toHaveLength(4);
  });
});

describe('takfönstrets regler', () => {
  it('behöver helt tak mot takfoten och nocken', () => {
    expect(errorKeys(designWithExtensions(roofWindowOn('roof-right', { eaveDistance: 0 })))).toContain('rule.roofWindowOnRoof');
    expect(errorKeys(designWithExtensions(roofWindowOn('roof-right', { eaveDistance: 120 })))).toContain('rule.roofWindowOnRoof');
  });

  it('får inte sitta där en takkupa eller en skorsten står', () => {
    expect(errorKeys(designWithExtensions(dormerOn('roof-right', { eaveDistance: 40 }), roofWindowOn('roof-right')))).toContain('rule.roofWindowOnRoof');
    expect(errorKeys(designWithExtensions(chimneyOn('roof-right', { eaveDistance: 40 }), roofWindowOn('roof-right')))).toContain('rule.roofWindowOnRoof');
  });

  it('kräver rutor som är minst 5 mm', () => {
    expect(errorKeys(designWithExtensions(roofWindowOn('roof-right', { width: 15, height: 15, mullions: 'six' })))).toContain('rule.windowPanesTooSmall');
  });
});

describe('nytt takfönster', () => {
  it('föreslås på takfallet och klarar reglerna', () => {
    const design = addProposedChild(designWithExtensions(), gingerbreadDomain, { parentId: 'S1', socketId: 'roof-right', objectTypeId: ROOF_WINDOW_TYPE_ID });
    const added = design.root.children[0]?.children.find((child) => child.type === ROOF_WINDOW_TYPE_ID);
    expect(added?.id).toBe('S1:TF1');
    expect(evaluateDesign(design, gingerbreadDomain, keyAsLabel).violations.filter((violation) => violation.level === 'error')).toEqual([]);
  });

  it('ärver form och storlek från förra takfönstret på sektionen', () => {
    const design = designWithExtensions(roofWindowOn('roof-right', { width: 20, height: 25, shape: 'arch', mullions: 'two' }));
    const added = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'roof-left', objectTypeId: ROOF_WINDOW_TYPE_ID });
    const second = added.root.children[0]?.children.filter((child) => child.type === ROOF_WINDOW_TYPE_ID)[1];
    expect(second?.params).toMatchObject({ width: 20, height: 25, shape: 'arch', mullions: 'two' });
  });
});
