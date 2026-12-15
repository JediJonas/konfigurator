import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/core/geometry/vector';
import { dot3, subtract3 } from '../../src/core/geometry/vector';
import type { Design } from '../../src/core/model/design';
import type { Socket } from '../../src/core/model/objectType';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { isOverRidge, pitchOfNormal } from '../../src/domains/gingerbread/objects/roofMount';
import { dormerOn } from './dormerFixtures';
import { houseWith, partById, worldCorners } from './roofFixtures';

const keyAsLabel = (key: string) => key;
/** Mallens hus med mansardtak: det nedre takfallet är cirka 43 mm långt, så en 40 mm hög kupa går över brytlinjen. */
const MANSARD_HOUSE = { width: 250, depth: 300, wallHeight: 140, roof: 'mansard' };
const ACROSS_BREAK = { width: 60, wallHeight: 40, eaveDistance: 10 };
const DORMER_PART_IDS = ['K1/side-right', 'K1/side-left', 'K1/gable-front'];

function houseWithDormer(params: Record<string, unknown>): Design {
  const design = houseWith(MANSARD_HOUSE);
  const section = design.root.children[0];
  if (section) section.children = [dormerOn('roof-lower-right', params)];
  return design;
}

function roofSocket(design: Design, socketId: string): Socket {
  const house = placeInstances(design, gingerbreadDomain).find((entry) => entry.instance.id === 'S1');
  const socket = house?.sockets.find((candidate) => candidate.id === socketId);
  if (!socket) throw new Error(`Saknar takfallet ${socketId}`);
  return socket;
}

function errorKeys(design: Design): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error')
    .map((violation) => violation.message);
}

function heightAbove(socket: Socket, point: Vec3): number {
  const length = Math.hypot(socket.frame.normal.x, socket.frame.normal.y, socket.frame.normal.z);
  return dot3(subtract3(point, socket.frame.origin), socket.frame.normal) / length;
}

describe('mansardtakets nedre takfall', () => {
  it('fortsätter i det övre ovanför brytlinjen, som är flackare', () => {
    const socket = roofSocket(houseWith(MANSARD_HOUSE), 'roof-lower-right');
    const top = Math.max(...socket.bounds.map((point) => point.y));
    expect(socket.continuation?.ownerPartId).toBe('S1/roof-upper-right');
    // 70° nedre och 45° övre lutning.
    expect(socket.continuation?.bendRadians).toBeCloseTo((25 * Math.PI) / 180);
    // Ovansidorna möts strax ovanför där det nedre takfallets del slutar.
    expect(socket.continuation?.v).toBeGreaterThan(top);
    expect(socket.continuation?.v).toBeLessThan(top + 2);
  });

  it('fortsätter bara över nocken på det övre takfallet och på ett sadeltak, inte över någon brytlinje', () => {
    const upper = roofSocket(houseWith(MANSARD_HOUSE), 'roof-upper-right');
    expect(upper.continuation?.ownerPartId).toBe('S1/roof-upper-left');
    expect(isOverRidge(upper.continuation!, pitchOfNormal(upper.frame.normal))).toBe(true);
    const gable = roofSocket(houseWith({ ...MANSARD_HOUSE, roof: 'gable' }), 'roof-right');
    expect(gable.continuation?.ownerPartId).toBe('S1/roof-left');
    expect(isOverRidge(gable.continuation!, pitchOfNormal(gable.frame.normal))).toBe(true);
  });
});

describe('takkupa över mansardtakets brytlinje', () => {
  for (const roof of ['gable', 'mansard']) {
    describe(`med ${roof === 'gable' ? 'sadeltak' : 'mansardtak'}`, () => {
      const design = houseWithDormer({ ...ACROSS_BREAK, roof });
      const parts = buildParts(design, gingerbreadDomain);

      it('går att bygga', () => {
        expect(errorKeys(design)).toEqual([]);
      });

      it('tar ett urtag ur både det nedre och det övre takfallet, som var och en blir hela', () => {
        // Hålet går över brytlinjen, så det blir ett urtag i kanten på båda delarna i stället för ett hål.
        expect(partById(parts, 'S1/roof-lower-right').outline.length).toBeGreaterThan(4);
        expect(partById(parts, 'S1/roof-upper-right').outline.length).toBeGreaterThan(4);
        expect(parts.filter((part) => part.id.startsWith('S1/roof-lower-right~'))).toEqual([]);
      });

      it('har väggar som står på båda takfallen och inte går ner genom något av dem', () => {
        const lower = roofSocket(design, 'roof-lower-right');
        const upper = roofSocket(design, 'roof-upper-right');
        for (const id of DORMER_PART_IDS) {
          const corners = worldCorners(partById(parts, id), true);
          // Varje hörn ligger på eller över minst ett av takfallen; takytan böjer nedåt vid brytlinjen.
          expect(corners.every((corner) => Math.max(heightAbove(lower, corner), heightAbove(upper, corner)) > -0.01)).toBe(true);
        }
        // Sidoväggens underkant följer det övre takfallet bortom brytlinjen.
        const onUpper = worldCorners(partById(parts, 'K1/side-right'), true).filter(
          (corner) => Math.abs(heightAbove(upper, corner)) < 0.01 && heightAbove(lower, corner) < -0.01,
        );
        expect(onUpper.length).toBeGreaterThan(0);
      });
    });
  }

  it('delar det nedre takfallet i två bitar när kupan står i liv med väggen', () => {
    const design = houseWithDormer({ ...ACROSS_BREAK, eaveDistance: 0, roof: 'mansard' });
    const parts = buildParts(design, gingerbreadDomain);
    expect(errorKeys(design)).toEqual([]);
    expect(parts.filter((part) => part.id.startsWith('S1/roof-lower-right')).map((part) => part.id)).toEqual(['S1/roof-lower-right', 'S1/roof-lower-right~2']);
    expect(partById(parts, 'S1/side-right').mergedPartIds).toContain('K1/gable-front');
  });

  it('behöver helt tak runt sig även på det övre takfallet, så den når inte nocken', () => {
    expect(errorKeys(houseWithDormer({ ...ACROSS_BREAK, wallHeight: 150, roof: 'gable' }))).toContain('rule.dormerOnRoof');
  });
});
