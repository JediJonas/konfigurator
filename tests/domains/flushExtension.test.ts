import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import type { Design } from '../../src/core/model/design';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { FLUSH_DEPTH_MM } from '../../src/domains/gingerbread/objects/sectionParams';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';
import { windowOn } from './openingFixtures';

const keyAsLabel = (key: string) => key;
/** En frontespis: lika hög vägg som huset, sadeltak och Längd 0. */
const FLUSH_PARAMS = { ...EXTENSION_PARAMS, width: 70, wallHeight: 100, depth: FLUSH_DEPTH_MM };

function evaluate(design: Design) {
  const { parts, violations } = evaluateDesign(design, gingerbreadDomain, keyAsLabel);
  return { parts, errors: violations.filter((violation) => violation.level === 'error').map((violation) => `${violation.instanceId}:${violation.message}`) };
}

describe('tillbyggnad i liv med väggen (Längd 0)', () => {
  it('har inga egna väggar, och gaveln blir en del av husets vägg', () => {
    const { parts, errors } = evaluate(designWithExtensions(extension('side-right', FLUSH_PARAMS)));
    expect(errors).toEqual([]);
    expect(parts.filter((part) => part.sourceInstanceId === 'S2' && part.id.includes('side'))).toEqual([]);
    expect(parts.find((part) => part.id === 'S2/gable-front')).toBeUndefined();
    const wall = parts.find((part) => part.id === 'S1/side-right');
    // Husets vägg är 100 mm hög och gavelspetsen når 35 mm över tillbyggnadens vägg vid 45°.
    expect(boundsOf(wall?.outline ?? []).maxY).toBeCloseTo(135, 0);
    expect(wall?.holes).toEqual([]);
    expect(parts.filter((part) => part.sourceInstanceId === 'S2').length).toBeGreaterThan(0);
  });

  it('tar ur husets takutsprång under tillbyggnadens tak', () => {
    const roofArea = (design: Design) =>
      evaluate(design)
        .parts.filter((part) => part.sourceInstanceId === 'S1' && part.id.includes('roof'))
        .reduce((sum, part) => sum + part.outline.length, 0);
    expect(roofArea(designWithExtensions(extension('side-right', FLUSH_PARAMS)))).toBeGreaterThan(roofArea(designWithExtensions()));
  });

  it('går bara på en vägg där husets tak lutar ner mot väggen', () => {
    expect(evaluate(designWithExtensions(extension('gable-front', FLUSH_PARAMS))).errors).toContain('S2:rule.sectionTooShort');
  });

  it('kräver sadeltak som inte är vridet', () => {
    expect(evaluate(designWithExtensions(extension('side-right', { ...FLUSH_PARAMS, isRoofTurned: true }))).errors).toContain('S2:rule.sectionTooShort');
    expect(evaluate(designWithExtensions(extension('side-right', { ...FLUSH_PARAMS, roof: 'hip' }))).errors).toContain('S2:rule.sectionTooShort');
  });

  it('går på gaveln när husets tak är vridet, eftersom taket då lutar ner mot den', () => {
    const design = designWithExtensions(extension('gable-front', FLUSH_PARAMS));
    const host = design.root.children[0];
    if (host) host.params = { ...host.params, isRoofTurned: true };
    expect(evaluate(design).errors).not.toContain('S2:rule.sectionTooShort');
  });
});

describe('fönster i gavelspetsen på en tillbyggnad i liv med väggen', () => {
  it('blir ett hål i husets vägg', () => {
    const flush = extension('side-right', FLUSH_PARAMS);
    flush.children = [windowOn('gable-front', { width: 20, height: 25, sillHeight: 90 })];
    const { parts, errors } = evaluate(designWithExtensions(flush));
    expect(errors).toEqual([]);
    expect(parts.find((part) => part.id === 'S1/side-right')?.holes).toHaveLength(1);
  });
});
