import { describe, expect, it } from 'vitest';
import { listOuterEdges } from '../../src/core/geometry/outerEdges';
import type { Design, Instance } from '../../src/core/model/design';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';

const domainBead = gingerbreadDomain.edgeBead;
if (!domainBead) throw new Error('Domänen saknar kristyr');
const options = { mergeDistance: domainBead.mergeDistance, maxHoleGap: domainBead.maxHoleGap, holeMargin: domainBead.radius };

/** Husets vänstra långvägg, där frontespisen och tillbyggnaden sitter. */
const WALL_X_MM = -100;
/** Takskivans ovansida på tillbyggnaden: vägghöjden 90 mm plus skivans 4 mm. */
const TERRACE_FLOOR_MM = 94;
/** Kantens överkant: takskivan plus kantens höjd, 20 mm. */
const RIM_TOP_MM = 114;
const TOLERANCE_MM = 2;

function attachedTo(socketId: string, u = 0): Instance['attachment'] {
  return { socketId, u, v: 0, rotationDegrees: 0 };
}

/**
 * En frontespis med ett högt fönster, och framför den en tillbyggnad med platt
 * tak och kant, som en takterrass. Frontespisens takutsprång skjuter ut över
 * terrassen (från ägarens hus Norrgården).
 */
function designWithTerrace(): Design {
  const terrace: Instance = {
    id: 'S3',
    type: 'gb.section',
    params: { width: 75, depth: 40, wallHeight: 90, roof: 'flat', rimHeight: 20, eaveOverhang: 0, gableOverhang: 6 },
    attachment: attachedTo('gable-front'),
    children: [],
  };
  const tallWindow: Instance = {
    id: 'S2:F1',
    type: 'gb.window',
    params: { width: 20, height: 50, sillHeight: 95 },
    attachment: attachedTo('gable-front'),
    children: [],
  };
  const frontispiece: Instance = {
    id: 'S2',
    type: 'gb.section',
    params: {
      width: 110,
      depth: 20,
      wallHeight: 110,
      roof: 'mansard',
      roofPitch: 50,
      mansardLowerPitch: 75,
      mansardBreakHeight: 55,
      rimHeight: 12,
      isFlush: true,
    },
    attachment: attachedTo('side-left'),
    children: [terrace, tallWindow],
  };
  const house: Instance = {
    id: 'S1',
    type: 'gb.section',
    params: { width: 200, depth: 240, wallHeight: 110, roof: 'mansard', mansardBreakHeight: 55 },
    attachment: attachedTo('ground'),
    children: [frontispiece],
  };
  return {
    version: 2,
    domain: 'gingerbread',
    domainVersion: 5,
    material: { id: 'gb.dough', thickness: 4 },
    root: { id: 'plate', type: 'gb.plate', params: {}, children: [house] },
  };
}

function listTerraceEdges() {
  return listOuterEdges(buildParts(designWithTerrace(), gingerbreadDomain), options).flatMap((line) =>
    line.slice(1).map((end, index) => ({ start: line[index] ?? end, end })),
  );
}

describe('kristyr på en takterrass under ett takutsprång', () => {
  it('går runt fönstret ner till terrassens golv', () => {
    const windowSides = listTerraceEdges().filter(
      ({ start, end }) =>
        Math.abs(start.x - WALL_X_MM) < 0.01 && Math.abs(end.x - WALL_X_MM) < 0.01 && Math.abs(start.z - end.z) < 0.01 && Math.abs(start.z) < 20,
    );
    expect(windowSides).toHaveLength(2);
    for (const { start, end } of windowSides) expect(Math.min(start.y, end.y)).toBeLessThan(TERRACE_FLOOR_MM + TOLERANCE_MM);
  });

  it('går längs kantens överkant ända fram till väggen', () => {
    const rimTops = listTerraceEdges().filter(
      ({ start, end }) =>
        Math.abs(start.y - RIM_TOP_MM) < 0.01 && Math.abs(end.y - RIM_TOP_MM) < 0.01 && Math.abs(start.z - end.z) < 0.01 && Math.abs(start.z) > 30,
    );
    const sides = new Set(rimTops.map(({ start }) => Math.sign(start.z)));
    expect(sides.size).toBe(2);
    for (const side of sides) {
      const reach = Math.max(...rimTops.filter(({ start }) => Math.sign(start.z) === side).flatMap(({ start, end }) => [start.x, end.x]));
      expect(reach).toBeGreaterThan(WALL_X_MM - TOLERANCE_MM);
    }
  });
});
