import { describe, expect, it } from 'vitest';
import { listOuterEdges } from '../../src/core/geometry/outerEdges';
import type { EdgeLine } from '../../src/core/geometry/outerEdges';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from './extensionFixtures';
import { windowOn } from './openingFixtures';
import { verandaOn } from './verandaFixtures';

const bead = gingerbreadDomain.edgeBead;
if (!bead) throw new Error('Domänen saknar kristyr');
const options = { mergeDistance: bead.mergeDistance, holeMargin: bead.radius };
const HEIGHT_TOLERANCE_MM = 0.6;

/** Lodräta linjer på verandans framsida (x = 120 i fixturen), som z-läge, från fatet upp till öppningarnas överkant (50 mm). */
function listFrontPostLines(lines: readonly EdgeLine[]): number[] {
  return lines
    .filter((line) => line.every((point) => Math.abs(point.x - 120) < 0.1 && Math.abs(point.z - (line[0]?.z ?? 0)) < 0.1))
    .filter((line) => Math.min(...line.map((point) => point.y)) <= HEIGHT_TOLERANCE_MM && Math.max(...line.map((point) => point.y)) >= 50 - HEIGHT_TOLERANCE_MM)
    .map((line) => Math.round((line[0]?.z ?? 0) * 10) / 10)
    .sort((a, b) => a - b);
}

describe('kristyr på verandan', () => {
  // Framsidan, 120 mm bred med ingång i mitten: stolpar vid hörnen och på var sida om ingången.
  const parts = buildParts(designWithExtensions(verandaOn('side-right')), gingerbreadDomain);
  const lines = listOuterEdges(parts, options);

  it('ger varje stolpe ett streck i varje kant från golvet upp till överkanten, och hörnen delar konturens streck', () => {
    const r = bead.radius;
    // Hörnen (±60) och stolparna mellan fälten och ingången, 10 mm breda, med strängen en strängradie in på stolpen.
    expect(listFrontPostLines(lines)).toEqual([-60, -50 - r, -25 + r, -15 - r, 15 + r, 25 - r, 50 + r, 60].map((z) => Math.round(z * 10) / 10));
  });

  it('lägger ett streck i överkant över hela bredden, ut till hörnen, och i räckets överkant mellan stolparnas streck', () => {
    const onFront = (line: EdgeLine, y: number) => line.filter((point) => Math.abs(point.x - 120) < 0.1 && Math.abs(point.y - y) < 0.1);
    // Överkantens streck bryter stolparna och går från hörn till hörn.
    const beam = lines.map((line) => onFront(line, 50 + bead.radius)).filter((points) => points.length >= 2);
    expect(beam).toHaveLength(1);
    const beamZs = (beam[0] ?? []).map((point) => point.z);
    expect(Math.min(...beamZs)).toBeLessThan(-57);
    expect(Math.max(...beamZs)).toBeGreaterThan(57);
    // Två fält har räcke; ingången har inget.
    const railings = lines.filter((line) => line.every((point) => Math.abs(point.x - 120) < 0.1 && Math.abs(point.y - (25 - bead.radius)) < 0.1));
    expect(railings).toHaveLength(2);
  });

  it('ger ett fönster på väggen bakom verandan kristyr', () => {
    const withWindow = buildParts(
      designWithExtensions(verandaOn('side-right'), windowOn('side-right', { width: 15, height: 15, sillHeight: 30 }, 37)),
      gingerbreadDomain,
    );
    const windowLines = listOuterEdges(withWindow, options).filter((line) =>
      line.some((point) => Math.abs(point.x - 70) < 3 && point.y > 25 && point.y < 55 && Math.abs(Math.abs(point.z) - 37) < 12),
    );
    expect(windowLines.length).toBeGreaterThan(0);
  });
});
