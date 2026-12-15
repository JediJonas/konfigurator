import { describe, expect, it } from 'vitest';
import { identityMatrix } from '../../src/core/geometry/matrix';
import { vec2 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';
import { buildDrawingPages } from '../../src/core/export/drawingDocument';
import { measureTotalArea } from '../../src/core/export/overviewSvg';
import { formatWholeNumber } from '../../src/core/text/strings.sv';
import { RULER_LENGTH_MM } from '../../src/core/export/pageFurniture';
import { LABEL_BLOCK_MM, layoutPartPages, TILE_OVERLAP_MM } from '../../src/core/layout/pageLayout';
import { drawableArea, PAPER_FORMATS } from '../../src/core/layout/paper';
import { groupIdenticalParts } from '../../src/core/layout/partGroups';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { designWithExtensions, extension } from '../domains/extensionFixtures';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';

function rectanglePart(id: string, width: number, height: number): Part {
  return {
    id,
    sourceInstanceId: 'X',
    labelKey: 'part.test',
    outline: [vec2(0, 0), vec2(width, 0), vec2(width, height), vec2(0, height)],
    holes: [],
    thickness: 4,
    transform: identityMatrix(),
    buildStep: 1,
  };
}

describe('dellista', () => {
  it('slår ihop delar med samma form och räknar dem', () => {
    const groups = groupIdenticalParts(buildParts(simpleHousePreset.create(), gingerbreadDomain));
    expect(groups.map((group) => [group.labelKey, group.count])).toEqual([
      ['part.sideWall', 2],
      ['part.gable', 2],
      ['part.roof', 2],
    ]);
  });
});

describe('delar med samma form', () => {
  const triangle = (id: string, points: [number, number][]): Part => ({ ...rectanglePart(id, 1, 1), outline: points.map(([x, y]) => vec2(x, y)) });

  it('räknas som samma oavsett var konturen börjar', () => {
    const groups = groupIdenticalParts([
      triangle('a', [
        [0, 0],
        [40, 0],
        [10, 30],
      ]),
      triangle('b', [
        [40, 0],
        [10, 30],
        [0, 0],
      ]),
    ]);
    expect(groups.map((group) => [group.count, group.mirroredCount])).toEqual([[2, 0]]);
  });

  it('räknas som samma oavsett i vilken ordning hålen kommer, men inte med hålen på andra ställen', () => {
    const hole = (x: number) => [vec2(x, 10), vec2(x, 20), vec2(x + 10, 20), vec2(x + 10, 10)];
    const wall = (id: string, holes: ReturnType<typeof hole>[]): Part => ({ ...rectanglePart(id, 100, 50), holes });
    expect(groupIdenticalParts([wall('a', [hole(10), hole(30)]), wall('b', [hole(30), hole(10)])]).map((group) => group.count)).toEqual([2]);
    expect(groupIdenticalParts([wall('a', [hole(10), hole(30)]), wall('b', [hole(10), hole(50)])]).map((group) => group.count)).toEqual([1, 1]);
  });

  it('slås ihop med sin spegelbild och räknas som spegelvänd', () => {
    const groups = groupIdenticalParts([
      triangle('a', [
        [0, 0],
        [40, 0],
        [10, 30],
      ]),
      triangle('b', [
        [0, 0],
        [40, 0],
        [30, 30],
      ]),
    ]);
    expect(groups.map((group) => [group.count, group.mirroredCount])).toEqual([[2, 1]]);
  });

  it('skriver hur många som skärs spegelvända', () => {
    const groups = groupIdenticalParts([
      triangle('a', [
        [0, 0],
        [40, 0],
        [10, 30],
      ]),
      triangle('b', [
        [0, 0],
        [40, 0],
        [30, 30],
      ]),
    ]);
    const [page] = layoutPartPages(groups, PAPER_FORMATS.A4);
    const pages = buildDrawingPages({
      parts: [
        triangle('a', [
          [0, 0],
          [40, 0],
          [10, 30],
        ]),
        triangle('b', [
          [0, 0],
          [40, 0],
          [30, 30],
        ]),
      ],
      paper: PAPER_FORMATS.A4,
      resolveLabel: (key) => key,
      overview: { title: 'Hus', materialLabel: 'Deg', thickness: 4, buildSteps: [], notes: [] },
    });
    expect(page?.shapes).toHaveLength(1);
    expect(pages.join('')).toContain('skär 2 st, varav 1 spegelvänd');
  });
});

describe('ritning med tillbyggnad', () => {
  const parts = buildParts(designWithExtensions(extension('side-right')), gingerbreadDomain);
  const groups = groupIdenticalParts(parts);

  it('ritar väggen med öppning för sig och den hela långväggen för sig', () => {
    const sideWalls = groups.filter((group) => group.labelKey === 'part.sideWall');
    expect(sideWalls.map((group) => group.partIds)).toEqual([['S1/side-right'], ['S1/side-left'], ['S2/side-right', 'S2/side-left']]);
  });

  it('namnger delarna som 3D-vyn, med sektionen och väggen', () => {
    const evaluation = evaluateDesign(designWithExtensions(extension('side-right')), gingerbreadDomain, (key) => gingerbreadDomain.strings[key] ?? key);
    const pages = buildDrawingPages({
      parts: evaluation.parts,
      placed: evaluation.placed,
      paper: PAPER_FORMATS.A4,
      resolveLabel: (key) => gingerbreadDomain.strings[key] ?? key,
      overview: { title: 'Hus', materialLabel: 'Deg', thickness: 4, buildSteps: [], notes: [] },
    });
    const drawing = pages.join('');
    expect(drawing).toContain('Sektion 2 › Vägg 1');
    expect(drawing).toContain('Sektion 1 › Vägg 1 och 3');
    expect(drawing).toContain('Sektion 1 › Tak sida 1');
    expect(drawing).not.toContain('Långvägg');
  });

  it('heter efter delens sort när objekten saknas', () => {
    const pages = buildDrawingPages({
      parts,
      paper: PAPER_FORMATS.A4,
      resolveLabel: (key) => key,
      overview: { title: 'Hus', materialLabel: 'Deg', thickness: 4, buildSteps: [], notes: [] },
    });
    expect(pages.join('')).toContain('part.gable');
  });
});

describe('sidindelning', () => {
  const a4 = PAPER_FORMATS.A4;

  it('lägger små delar på samma sida', () => {
    const groups = groupIdenticalParts([rectanglePart('a', 50, 40), rectanglePart('b', 60, 30)]);
    expect(layoutPartPages(groups, a4)).toHaveLength(1);
  });

  it('ger en smal del lika mycket plats på hyllan som dess etikett, så att etiketterna inte går in i varandra', () => {
    const groups = groupIdenticalParts([rectanglePart('a', 15, 40), rectanglePart('b', 16, 30)]);
    const [page] = layoutPartPages(groups, a4, () => ({ width: 50, height: LABEL_BLOCK_MM }));
    const [first, second] = page?.shapes ?? [];
    expect((second?.labelAt?.x ?? 0) - (first?.labelAt?.x ?? 0)).toBeGreaterThanOrEqual(50);
  });

  it('vrider en lång del så att den ryms på en sida', () => {
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 250, 100)]), a4);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.shapes[0]?.isRotated).toBe(true);
  });

  it('delar upp en stor del i bitar som överlappar 10 mm', () => {
    const area = drawableArea(a4);
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 300, 400)]), a4);
    expect(pages.length).toBeGreaterThan(1);
    const [first, second] = pages.map((page) => page.shapes[0]);
    if (!first?.tile || !second?.tile) throw new Error('Bitarna saknar skarvinfo');
    const shift = (first.outline[0]?.x ?? 0) - (second.outline[0]?.x ?? 0);
    expect(shift).toBeCloseTo(area.width - TILE_OVERLAP_MM);
    expect(first.tile.joinLines.length).toBeGreaterThan(0);
  });

  it('lägger låga bitar av en stor del och små delar på samma sida', () => {
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 300, 60), rectanglePart('b', 50, 40)]), a4);
    expect(pages).toHaveLength(1);
    expect(pages.flatMap((page) => page.shapes).filter((shape) => shape.tile && shape.labelAt)).toHaveLength(2);
  });

  it('klipper en bit till det som är kvar av delen, så att resten av sidan kan användas', () => {
    const area = drawableArea(a4);
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 300, 60)]), a4);
    const clips = pages.flatMap((page) => page.shapes).map((shape) => shape.tile?.clip);
    expect(clips.map((clip) => clip?.width)).toEqual([area.width, 300 - (area.width - TILE_OVERLAP_MM)]);
    expect(clips.every((clip) => clip?.height === 60)).toBe(true);
  });

  it('lägger delarna i nummerordning, även när en senare del skulle rymmas på en tidigare sida', () => {
    const groups = groupIdenticalParts([rectanglePart('a', 300, 120), rectanglePart('b', 300, 80), rectanglePart('c', 40, 30)]);
    const numbers = layoutPartPages(groups, a4).flatMap((page) => page.shapes.map((shape) => shape.group.number));
    expect(numbers).toEqual([...numbers].sort((x, y) => x - y));
  });

  it('ställer bitarna av en del i ordning', () => {
    const groups = groupIdenticalParts([rectanglePart('a', 80, 140), rectanglePart('b', 290, 140), rectanglePart('c', 60, 100)]);
    const tiles = layoutPartPages(groups, a4).flatMap((page) => page.shapes.filter((shape) => shape.tile).map((shape) => shape.tile?.index));
    expect(tiles).toEqual([1, 2]);
  });

  it('har bara en bit utan etikett per sida, eftersom sidfoten bara rymmer en', () => {
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 90, 252), rectanglePart('b', 91, 252)]), a4);
    expect(pages).toHaveLength(2);
    expect(pages.every((page) => page.shapes.filter((shape) => shape.tile && !shape.labelAt).length === 1)).toBe(true);
  });

  it('ritar delarna i skala 1:1', () => {
    const pages = layoutPartPages(groupIdenticalParts([rectanglePart('a', 123, 45)]), a4);
    const xs = pages[0]?.shapes[0]?.outline.map((p) => p.x) ?? [];
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(123);
  });
});

describe('ritningens sidor', () => {
  const pages = buildDrawingPages({
    parts: buildParts(simpleHousePreset.create(), gingerbreadDomain),
    paper: PAPER_FORMATS.A4,
    resolveLabel: (key) => gingerbreadDomain.strings[key] ?? key,
    overview: { title: 'Test', materialLabel: 'Deg', thickness: 4, buildSteps: [{ step: 1, label: 'Väggar' }], notes: [] },
  });

  it('har en översiktssida och sidor med delar', () => {
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages[0]).toContain('Delar');
  });

  it('skriver hur många delar som ska skäras ut och deras sammanlagda yta i cm²', () => {
    const parts = buildParts(simpleHousePreset.create(), gingerbreadDomain);
    const areaCm2 = formatWholeNumber(measureTotalArea(groupIdenticalParts(parts)) / 100);
    expect(pages[0]).toContain(`Totalt ${parts.length} delar att skära ut, sammanlagt ${areaCm2} cm².`);
  });

  it('har en 10 cm kontrollinjal och sidnummer på varje sida utom den första, och ingen utskriftstext', () => {
    for (const page of pages) expect(page).not.toContain('faktisk storlek');
    expect(pages[0]).not.toContain('Kontroll: 10 cm');
    expect(pages[0]).not.toMatch(/Sida \d+ av \d+/);
    for (const page of pages.slice(1)) expect(page).toContain(`x2="${10 + RULER_LENGTH_MM}"`);
  });

  it('har linjalens text på samma rad som sidnumret, längst ner på sidan', () => {
    const baseline = PAPER_FORMATS.A4.height - 10;
    for (const page of pages.slice(1)) {
      expect(page).toMatch(new RegExp(`y="${baseline}"[^>]*>Kontroll: 10 cm<`));
      expect(page).toMatch(new RegExp(`y="${baseline}"[^>]*>Sida \\d+ av \\d+<`));
    }
  });

  it('låter bilden av huset fylla första sidan och ställer dellistan på sidan efter', () => {
    const withImage = buildDrawingPages({
      parts: buildParts(simpleHousePreset.create(), gingerbreadDomain),
      paper: PAPER_FORMATS.A4,
      resolveLabel: (key) => gingerbreadDomain.strings[key] ?? key,
      overview: {
        title: 'Test',
        materialLabel: 'Deg',
        thickness: 4,
        buildSteps: [],
        notes: [],
        overviewImage: { dataUrl: 'data:image/png;base64,AA', aspectRatio: 1 },
      },
    });
    expect(withImage).toHaveLength(pages.length + 1);
    expect(withImage[0]).toContain('<image');
    expect(withImage[0]).not.toContain('Delar');
    expect(withImage[1]).toContain('Delar');
    expect(withImage[1]).toContain(`Sida 2 av ${withImage.length}`);
    // Kvadratisk bild på A4: lika bred som sidan innanför marginalerna och 20 mm luft på var sida.
    expect(withImage[0]).toContain('x="30"');
    expect(withImage[0]).toContain('width="150" height="150"');
  });

  it('har sidan i millimeter', () => {
    expect(pages[0]).toContain('width="210mm" height="297mm" viewBox="0 0 210 297"');
  });

  it('skriver antal att skära', () => {
    expect(pages.slice(1).join('')).toContain('skär 2 st');
  });
});

describe('total yta', () => {
  const square = (side: number) => [vec2(0, 0), vec2(side, 0), vec2(side, side), vec2(0, side)];
  const group = (side: number, count: number, holes: number[] = []) => ({
    number: 1,
    labelKey: 'part.test',
    outline: square(side),
    holes: holes.map(square),
    thickness: 4,
    count,
    mirroredCount: 0,
    partIds: [],
    buildStep: 1,
  });

  it('räknar varje del i gruppen och drar ifrån hålen', () => {
    expect(measureTotalArea([group(100, 3), group(50, 2, [10])])).toBe(3 * 10_000 + 2 * (2_500 - 100));
  });

  it('skriver heltal med mellanslag mellan tusentalen', () => {
    expect(formatWholeNumber(980.4)).toBe('980');
    expect(formatWholeNumber(12_345.6)).toBe('12 346');
    expect(formatWholeNumber(1_234_567)).toBe('1 234 567');
  });
});
