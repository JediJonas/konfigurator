import { describe, expect, it } from 'vitest';
import { signedArea } from '../../src/core/geometry/polygon';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { setParamWithinRules } from '../../src/core/rules/paramAdjustment';
import { findInstance } from '../../src/core/model/instanceTree';
import type { Design } from '../../src/core/model/design';
import type { Part } from '../../src/core/model/part';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions, extension, EXTENSION_PARAMS, HOST_PARAMS } from './extensionFixtures';
import { houseWithTower } from './neighborFixtures';
import { worldCorners } from './roofFixtures';

/** Husets nock: väggen plus halva bredden vid 45°. */
const HOST_RIDGE_MM = HOST_PARAMS.wallHeight + HOST_PARAMS.width / 2;
/** Väggarna går upp över husets vägg (100 mm) men inte över nocken, med ett flackare tak så att det ryms under nocken. */
const ABOVE_HOST_WALL = { ...EXTENSION_PARAMS, wallHeight: 120, roofPitch: 25 };

function errorsFor(design: Design): string[] {
  return evaluateDesign(design, gingerbreadDomain, (key) => key)
    .violations.filter((violation) => violation.level === 'error')
    .map((violation) => violation.message);
}

function areaOf(parts: readonly Part[], prefix: string): number {
  return parts
    .filter((part) => part.id === prefix || part.id.startsWith(`${prefix}~`))
    .reduce((sum, part) => sum + Math.abs(signedArea(part.outline)) - part.holes.reduce((holes, hole) => holes + Math.abs(signedArea(hole)), 0), 0);
}

describe('tillbyggnad vars väggar går upp över värdens vägg (ägarens önskan)', () => {
  const design = designWithExtensions(extension('side-right', ABOVE_HOST_WALL));
  const parts = buildParts(design, gingerbreadDomain);
  const alone = buildParts(designWithExtensions(), gingerbreadDomain);

  it('är en tillbyggnad med tre väggar, utan egen vägg mot huset', () => {
    expect(findInstance(design.root, 'S2')?.attachment?.socketId).toBe('side-right');
    expect(errorsFor(design)).toEqual([]);
    expect(parts.some((part) => part.id === 'S2/gable-back')).toBe(false);
  });

  it('har en kind mot husets tak: väggen går in över huset och kapas mot taket', () => {
    const wall = parts.find((part) => part.id === 'S2/side-right');
    const hostWallDistance = ABOVE_HOST_WALL.depth - 4;
    const reach = Math.max(...(wall?.outline ?? []).map((point) => point.x));
    expect(reach).toBeGreaterThan(hostWallDistance);
    // Kinden står bara ovanför husets tak, så ingenting går ner i huset.
    const corners = parts.filter((part) => part.sourceInstanceId === 'S2' && part.id.startsWith('S2/side')).flatMap((part) => worldCorners(part));
    expect(Math.max(...corners.map((corner) => corner.y))).toBeCloseTo(ABOVE_HOST_WALL.wallHeight);
  });

  it('tar bara en smal skåra längst ner i husets takskiva, så att väggarna får plats (ägarens önskan)', () => {
    const slab = areaOf(parts, 'S1/roof-right');
    const full = areaOf(alone, 'S1/roof-right');
    expect(slab).toBeLessThan(full - 10);
    expect(slab).toBeGreaterThan(full * 0.8);
    expect(areaOf(parts, 'S1/roof-left')).toBeCloseTo(areaOf(alone, 'S1/roof-left'));
  });

  it('lämnar husets tak helt när väggarna inte når över husets vägg', () => {
    const low = buildParts(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, wallHeight: 80 })), gingerbreadDomain);
    expect(areaOf(low, 'S1/roof-right')).toBeCloseTo(areaOf(alone, 'S1/roof-right'));
  });

  it('har tillbyggnadens tak rakt intill väggen utan hack när urtaget sitter i husets tak (ägarens önskan)', () => {
    const flush = { ...ABOVE_HOST_WALL, roofPitch: 45, eaveOverhang: 0, gableOverhang: 0 };
    const roof = worldCorners(buildParts(designWithExtensions(extension('side-right', flush)), gingerbreadDomain).find((part) => part.id === 'S2/roof-right') as Part);
    const hostWallX = HOST_PARAMS.width / 2;
    // Rakt vid väggen och sedan snett upp: inget hörn strax utanför väggen.
    expect(roof.filter((corner) => corner.x > hostWallX + 0.5 && corner.x < hostWallX + 10)).toEqual([]);
  });

  it('lämnar husets tak helt så länge väggarna inte går upp över husets vägg (ägarens önskan)', () => {
    for (const wallHeight of [40, 80, HOST_PARAMS.wallHeight]) {
      const low = buildParts(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, wallHeight })), gingerbreadDomain);
      for (const id of ['S1/roof-right', 'S1/roof-left']) expect(areaOf(low, id)).toBeCloseTo(areaOf(alone, id));
    }
  });

  it('märker urtaget i husets tak, så att kanterna längs det inte får kristyr (ägarens önskan)', () => {
    expect(parts.find((part) => part.id === 'S1/roof-right')?.cutouts?.length).toBeGreaterThan(0);
    expect(alone.find((part) => part.id === 'S1/roof-right')?.cutouts).toBeUndefined();
    expect(parts.find((part) => part.id === 'S1/roof-left')?.cutouts).toBeUndefined();
  });

  it('flyttar tillbyggnaden bredvid när väggarna går upp över husets nock, med egen vägg och bara tak över sig själv', () => {
    const tall = setParamWithinRules(design, gingerbreadDomain, { instanceId: 'S2', key: 'wallHeight', value: HOST_RIDGE_MM + 10 });
    expect(findInstance(tall.root, 'S2')?.attachment?.socketId).toBe('beside-side-right');
    const tallParts = buildParts(tall, gingerbreadDomain);
    expect(tallParts.some((part) => part.id === 'S2/gable-back')).toBe(true);
  });

  it('kapar en sektion bredvid mot huset som förut', () => {
    const tower = houseWithTower({ width: 60, depth: 60, wallHeight: 190, roof: 'spire8' });
    expect(buildParts(tower, gingerbreadDomain).some((part) => part.id === 'S2/gable-back')).toBe(true);
  });
});
