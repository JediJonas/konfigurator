import { describe, expect, it } from 'vitest';
import { listOuterEdges } from '../../src/core/geometry/outerEdges';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from './extensionFixtures';
import { DOOR_PARAMS, WINDOW_PARAMS, doorOn, windowOn } from './openingFixtures';

const domainBead = gingerbreadDomain.edgeBead;
if (!domainBead) throw new Error('Domänen saknar kristyr');
const bead = domainBead;
const options = { mergeDistance: bead.mergeDistance, maxHoleGap: bead.maxHoleGap, holeMargin: bead.radius };
/** Högerväggen ligger i x = 70 i fixturen, med fönstret mitt på och dörren till höger om det. */
const WALL_X_MM = 70;
const MIN_VERTICAL_MM = 10;

/** Lodräta streck på högerväggen mellan fönstret och dörren, som z-läge. */
function listLinesBetween(gap: number): number[] {
  const windowEdge = WINDOW_PARAMS.width / 2;
  const parts = buildParts(designWithExtensions(windowOn('side-right'), doorOn('side-right', {}, windowEdge + gap + DOOR_PARAMS.width / 2)), gingerbreadDomain);
  return listOuterEdges(parts, options)
    .flatMap((line) => line.slice(1).map((end, index) => ({ start: line[index] ?? end, end })))
    .filter(({ start, end }) => Math.abs(start.x - WALL_X_MM) < 0.01 && Math.abs(end.x - WALL_X_MM) < 0.01 && Math.abs(start.z - end.z) < 0.01)
    .filter(({ start, end }) => Math.abs(start.y - end.y) > MIN_VERTICAL_MM && start.z > windowEdge && start.z < windowEdge + gap + bead.radius * 2)
    .map(({ start }) => Math.round(start.z * 10) / 10);
}

describe('kristyr mellan fönster och dörr', () => {
  it('ger fönstret och dörren var sin linje när det är mer än 5 mm vägg mellan dem', () => {
    expect(new Set(listLinesBetween(10)).size).toBe(2);
    expect(new Set(listLinesBetween(6)).size).toBe(2);
  });

  it('slår ihop dem till en linje med 5 mm vägg mellan, som på var sin sida om en spröjs', () => {
    const middle = WINDOW_PARAMS.width / 2 + 2.5;
    expect(listLinesBetween(5)).toContain(middle);
  });
});
