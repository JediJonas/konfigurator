import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/core/geometry/vector';
import { dot3, subtract3 } from '../../src/core/geometry/vector';
import type { Design } from '../../src/core/model/design';
import type { Socket } from '../../src/core/model/objectType';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { findAllowedParamRange } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { chimneyOn } from './chimneyFixtures';
import { dormerOn } from './dormerFixtures';
import { designWithExtensions } from './extensionFixtures';
import { allCorners, partById } from './roofFixtures';

/** Nocken ligger 109 mm från takfoten längs lutningen på värdhuset (45°). Med 90 mm står 20 mm djup skorsten över den, mitten före. */
const OVER_RIDGE = { eaveDistance: 90, depth: 20, height: 30 };
const HEIGHT_TOLERANCE_MM = 1e-3;

function roofSocket(design: Design, socketId: string): Socket {
  const socket = placeInstances(design, gingerbreadDomain)
    .find((entry) => entry.instance.id === 'S1')
    ?.sockets.find((candidate) => candidate.id === socketId);
  if (!socket) throw new Error(`Saknar takfallet ${socketId}`);
  return socket;
}

function heightAbove(socket: Socket, point: Vec3): number {
  const length = Math.hypot(socket.frame.normal.x, socket.frame.normal.y, socket.frame.normal.z);
  return dot3(subtract3(point, socket.frame.origin), socket.frame.normal) / length;
}

function errorKeys(design: Design): string[] {
  return evaluateDesign(design, gingerbreadDomain, (key) => key)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === 'SK1')
    .map((violation) => violation.message);
}

describe('skorsten över nocken', () => {
  const design = designWithExtensions(chimneyOn('roof-right', OVER_RIDGE));
  const parts = buildParts(design, gingerbreadDomain);
  const [near, far] = [roofSocket(design, 'roof-right'), roofSocket(design, 'roof-left')];
  const chimneyParts = parts.filter((part) => part.sourceInstanceId === 'SK1');
  // Över nocken är taket det högsta av de två takfallen.
  const heightAboveRoof = (point: Vec3) => Math.max(heightAbove(near, point), heightAbove(far, point));
  const ridgeTop = near.frame.origin.y + (near.continuation?.v ?? 0) * Math.sin(Math.PI / 4);

  it('klarar reglerna', () => {
    expect(errorKeys(design)).toEqual([]);
  });

  it('har sidor med en spets vid nocken, som står på båda takfallen', () => {
    for (const id of ['SK1/side-right', 'SK1/side-left']) {
      expect(partById(parts, id).outline).toHaveLength(5);
      const heights = allCorners(partById(parts, id)).map((corner) => heightAboveRoof(corner));
      expect(Math.min(...heights)).toBeGreaterThan(-HEIGHT_TOLERANCE_MM);
      expect(heights.filter((height) => Math.abs(height) < HEIGHT_TOLERANCE_MM)).toHaveLength(6);
    }
  });

  it('är så hög över taket som höjden vid nocken, där taket är högst, och alla sidor slutar i samma höjd', () => {
    const tops = chimneyParts.map((part) => Math.max(...allCorners(part).map((corner) => corner.y)));
    for (const top of tops) expect(top - ridgeTop).toBeCloseTo(OVER_RIDGE.height, 3);
  });

  it('har baksidan ner till takfallet på andra sidan', () => {
    // Den når ner till takytan vid sin nedre yta, utsidan, som de andra sidorna.
    const heights = allCorners(partById(parts, 'SK1/back')).map((corner) => heightAbove(far, corner));
    expect(heights.filter((height) => Math.abs(height) < HEIGHT_TOLERANCE_MM)).toHaveLength(2);
  });

  it('får inte stå på samma yta som en takkupa på andra sidan nocken', () => {
    const withDormer = designWithExtensions(chimneyOn('roof-right', OVER_RIDGE), dormerOn('roof-left', { eaveDistance: 70 }));
    expect(errorKeys(withDormer)).toContain('rule.chimneyOnRoof');
    const belowRidge = designWithExtensions(chimneyOn('roof-right', { ...OVER_RIDGE, eaveDistance: 60 }), dormerOn('roof-left', { eaveDistance: 70 }));
    expect(errorKeys(belowRidge)).toEqual([]);
  });

  it('kan flyttas från under nocken tills mitten står på den, men inte längre', () => {
    const below = designWithExtensions(chimneyOn('roof-right', { ...OVER_RIDGE, eaveDistance: 60 }));
    const range = findAllowedParamRange(below, gingerbreadDomain, { instanceId: 'SK1', param: 'eaveDistance', current: 60, step: 5, min: 0, max: 300 });
    expect(range.max).toBe(95);
  });

  it('går att pröva när baksidan står vid nocken och något annat står på andra sidan', () => {
    // Baksidan slutar strax under nocken, så kanten av helt tak når över den men skorstenen själv inte.
    const design = designWithExtensions(chimneyOn('roof-right', { ...OVER_RIDGE, eaveDistance: 80 }), dormerOn('roof-left'));
    expect(errorKeys(design)).toEqual([]);
  });

  it('står med mitten precis på nocken när det sista steget går förbi den', () => {
    const centered = buildParts(designWithExtensions(chimneyOn('roof-right', { ...OVER_RIDGE, eaveDistance: 95 })), gingerbreadDomain);
    const peak = partById(centered, 'SK1/side-right').outline[1];
    expect(peak?.x).toBeCloseTo(OVER_RIDGE.depth / 2, 6);
    expect(partById(centered, 'SK1/side-left').outline[1]?.x).toBeCloseTo(OVER_RIDGE.depth / 2, 6);
  });

  it('står inte över nocken på ett pulpettak, som inte har någon', () => {
    const shed = designWithExtensions(chimneyOn('roof', { ...OVER_RIDGE, eaveDistance: 60 }));
    const host = shed.root.children[0];
    if (host) host.params = { ...host.params, roof: 'shed' };
    expect(roofSocket(shed, 'roof').continuation).toBeUndefined();
  });
});
