import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import type { Design } from '../../src/core/model/design';
import type { Part } from '../../src/core/model/part';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions, extension, HOST_PARAMS } from './extensionFixtures';
import { houseWithTower } from './neighborFixtures';
import { isRoofPart, worldCorners } from './roofFixtures';

/** Husets högra långvägg står vid x = halva bredden. */
const HOST_WALL_X = HOST_PARAMS.width / 2;
/** Strax högre väggar än husets, så att sektionen står bredvid, men taket under husets nock. */
const NEIGHBOR_BELOW_RIDGE = { width: 60, depth: 60, wallHeight: 105, roofPitch: 45, eaveOverhang: 8, gableOverhang: 8 };
const MARGIN_MM = 0.01;

function errorsFor(design: Design): string[] {
  return evaluateDesign(design, gingerbreadDomain, (key) => key)
    .violations.filter((violation) => violation.level === 'error')
    .map((violation) => violation.message);
}

function roofCornersOf(parts: readonly Part[], instanceId: string) {
  return parts.filter((part) => part.sourceInstanceId === instanceId && isRoofPart(part)).flatMap((part) => worldCorners(part));
}

describe('tak som ansluter hela vägen', () => {
  it('lägger taket på en sektion bredvid i vinkelränna när det ryms under husets tak', () => {
    const design = houseWithTower(NEIGHBOR_BELOW_RIDGE);
    expect(design.root.children[0]?.children[0]?.attachment?.socketId).toBe('beside-side-right');
    expect(errorsFor(design)).toEqual([]);
    const corners = roofCornersOf(buildParts(design, gingerbreadDomain), 'S2');
    // Taket går förbi husets takutsprång och upp på husets tak, som en tillbyggnads.
    expect(Math.min(...corners.map((corner) => corner.x))).toBeLessThan(HOST_WALL_X - HOST_PARAMS.eaveOverhang);
    // Men aldrig förbi husets nock.
    expect(Math.min(...corners.map((corner) => corner.x))).toBeGreaterThan(0);
  });

  it('förlänger inte taket på ett torn som är högre än huset', () => {
    const design = houseWithTower({ width: 60, depth: 60, wallHeight: 190, roof: 'spire8' });
    const roof = buildParts(design, gingerbreadDomain).filter((part) => part.sourceInstanceId === 'S2' && isRoofPart(part));
    expect(roof.some((part) => part.isAwaitingTrim)).toBe(false);
    // Tornets takutsprång når bara sitt utsprång in över huset.
    const corners = roof.flatMap((part) => worldCorners(part));
    expect(Math.min(...corners.map((corner) => corner.x))).toBeGreaterThan(HOST_WALL_X - HOST_PARAMS.eaveOverhang - 1);
  });

  it('låter kanten runt ett platt tak bryta av tillbyggnadens tak (ägarens önskan)', () => {
    const design = designWithExtensions(extension('side-right', { width: 80, depth: 60, wallHeight: 90, roofPitch: 30, eaveOverhang: 8, gableOverhang: 8 }));
    const host = design.root.children[0];
    if (host) host.params = { ...HOST_PARAMS, roof: 'flat' };
    expect(host?.children[0]?.attachment?.socketId).toBe('side-right');
    const corners = roofCornersOf(buildParts(design, gingerbreadDomain), 'S2');
    const plateEdgeX = HOST_WALL_X + HOST_PARAMS.eaveOverhang;
    // Inget av tillbyggnadens tak når över takskivans undersida innanför kanten.
    const overPlate = corners.filter((corner) => corner.x < plateEdgeX - MARGIN_MM && corner.y > HOST_PARAMS.wallHeight + MARGIN_MM);
    expect(overPlate).toEqual([]);
    // Taket når fram till kanten.
    expect(Math.min(...corners.filter((corner) => corner.y > HOST_PARAMS.wallHeight + 1).map((corner) => corner.x))).toBeCloseTo(plateEdgeX, 1);
  });
});

