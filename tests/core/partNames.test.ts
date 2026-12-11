import { describe, expect, it } from 'vitest';
import { buildDrawingPages, listDrawingGroups } from '../../src/core/export/drawingDocument';
import { renderFooter } from '../../src/core/export/pageFurniture';
import { combinePartPaths, listPartPaths } from '../../src/core/export/partNames';
import { PAPER_FORMATS } from '../../src/core/layout/paper';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { chimneyOn } from '../domains/chimneyFixtures';
import { dormerOn } from '../domains/dormerFixtures';
import { designWithExtensions } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

const translate = (key: string) => gingerbreadDomain.strings[key] ?? key;

describe('delarnas namn på ritningen', () => {
  const design = designWithExtensions(
    windowOn('side-left', { hasShutters: true }, 0, 'S1:F1'),
    dormerOn('roof-right', {}, 0, 'S1:K1'),
    chimneyOn('roof-left', {}, 0, 'S1:SK1'),
  );
  const evaluation = evaluateDesign(design, gingerbreadDomain, translate);
  const paths = listPartPaths(evaluation.parts, evaluation.placed, translate);

  it('använder samma namn som 3D-vyn: sektionen, väggen och takfallet', () => {
    expect(paths.get('S1/side-right')).toEqual(['Sektion 1', 'Vägg 2']);
    expect(paths.get('S1/gable-front')).toEqual(['Sektion 1', 'Vägg 1']);
    expect(paths.get('S1/roof-left')).toEqual(['Sektion 1', 'Tak sida 2']);
  });

  it('namnger delar på fönster, kupor och skorstenar efter objektet och delens sort', () => {
    expect(paths.get('S1:F1/shutter-left')).toEqual(['Sektion 1', 'Fönster 1', 'Fönsterlucka']);
    expect(paths.get('S1:K1/side-left')).toEqual(['Sektion 1', 'Takkupa 1', 'Kupans sidovägg']);
    expect(paths.get('S1:SK1/front')).toEqual(['Sektion 1', 'Skorsten 1', 'Skorstenens framsida']);
  });

  it('bryter ett långt namn på en smal del i stället för att ge den en hel rad', () => {
    const pages = buildDrawingPages({
      parts: evaluation.parts,
      placed: evaluation.placed,
      paper: PAPER_FORMATS.A4,
      resolveLabel: translate,
      overview: { title: 'Hus', materialLabel: 'Deg', thickness: 4, buildSteps: [], notes: [] },
    });
    const drawing = pages.join('');
    expect(drawing).toMatch(/>\d+\. Sektion 1 › Skorsten 1 ›<\/text>/);
    expect(drawing).toContain('>Skorstenens framsida</text>');
  });
});

describe('delarnas nummer', () => {
  it('följer väggarnas nummer inom byggsteget', () => {
    const evaluation = evaluateDesign(designWithExtensions(), gingerbreadDomain, translate);
    const { groups, nameGroup } = listDrawingGroups({ parts: evaluation.parts, placed: evaluation.placed, resolveLabel: translate });
    expect(groups.map((group) => `${group.number}. ${nameGroup(group)}`)).toEqual([
      '1. Sektion 1 › Vägg 1 och 3',
      '2. Sektion 1 › Vägg 2 och 4',
      '3. Sektion 1 › Tak sida 1 och 2',
    ]);
  });
});

describe('ett namn för delar med samma form', () => {
  it('slår ihop väggar som bara skiljer sig i numret', () => {
    expect(
      combinePartPaths([
        ['Sektion 1', 'Vägg 3'],
        ['Sektion 1', 'Vägg 1'],
      ]),
    ).toBe('Sektion 1 › Vägg 1 och 3');
    expect(
      combinePartPaths([
        ['Sektion 1', 'Tak sida 1'],
        ['Sektion 1', 'Tak sida 2'],
      ]),
    ).toBe('Sektion 1 › Tak sida 1 och 2');
  });

  it('skriver samma namn en gång', () => {
    expect(
      combinePartPaths([
        ['Sektion 1', 'Fönster 1', 'Fönsterlucka'],
        ['Sektion 1', 'Fönster 1', 'Fönsterlucka'],
      ]),
    ).toBe('Sektion 1 › Fönster 1 › Fönsterlucka');
  });

  it('slår ihop likadana delar på flera objekt', () => {
    const towers = [
      ['Sektion 2', 'Vägg 1'],
      ['Sektion 2', 'Vägg 3'],
      ['Sektion 3', 'Vägg 1'],
      ['Sektion 3', 'Vägg 3'],
    ];
    expect(combinePartPaths(towers)).toBe('Sektion 2 och 3 › Vägg 1 och 3');
    expect(
      combinePartPaths([
        ['Sektion 1', 'Vägg 1'],
        ['Sektion 2', 'Vägg 3'],
        ['Sektion 4', 'Vägg 3'],
      ]),
    ).toBe('Sektion 1 › Vägg 1; Sektion 2 och 4 › Vägg 3');
  });
});

describe('sidfotens text för en stor del', () => {
  it('bryts uppåt så att den inte går in i kontrollinjalen', () => {
    const footer = renderFooter(PAPER_FORMATS.A4, 3, 9, '4. Sektion 2 och 3 › Tak sida 1 och 2, bit 1 av 2, skär 2 st, 105 × 260 mm');
    expect(footer.match(/text-anchor="end">[^<]*Sektion/g)).toHaveLength(1);
    expect((footer.match(/<text[^>]*text-anchor="end"/g) ?? []).length).toBeGreaterThan(2);
  });
});
