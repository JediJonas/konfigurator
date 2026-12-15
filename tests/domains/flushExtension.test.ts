import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import type { Design } from '../../src/core/model/design';
import { describeParams } from '../../src/core/model/paramForm';
import { sectionParams } from '../../src/domains/gingerbread/objects/sectionParams';
import { verandaParams } from '../../src/domains/gingerbread/objects/veranda/verandaParams';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { isBesideSocketId } from '../../src/domains/gingerbread/objects/sectionSockets';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';
import { windowOn } from './openingFixtures';

const keyAsLabel = (key: string) => key;
/** En frontespis: lika hög vägg som huset, sadeltak och I liv med husets vägg. */
const FLUSH_PARAMS = { ...EXTENSION_PARAMS, width: 70, wallHeight: 100, isFlush: true };

function evaluate(design: Design) {
  const { parts, violations } = evaluateDesign(design, gingerbreadDomain, keyAsLabel);
  return { parts, errors: violations.filter((violation) => violation.level === 'error').map((violation) => `${violation.instanceId}:${violation.message}`) };
}

describe('tillbyggnad i liv med väggen', () => {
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
    expect(evaluate(designWithExtensions(extension('gable-front', FLUSH_PARAMS))).errors).toContain('S2:rule.flushNotPossible');
  });

  it('går med mansardtak, och gaveln med mansardens form blir en del av husets vägg', () => {
    const { parts, errors } = evaluate(designWithExtensions(extension('side-right', { ...FLUSH_PARAMS, roof: 'mansard' })));
    expect(errors).toEqual([]);
    expect(parts.filter((part) => part.sourceInstanceId === 'S2' && part.id.includes('side'))).toEqual([]);
    expect(parts.find((part) => part.id === 'S2/gable-front')).toBeUndefined();
    expect(parts.filter((part) => part.sourceInstanceId === 'S2' && part.id.includes('roof'))).toHaveLength(4);
    // Mansardgaveln har två brytpunkter på varje sida och en topp, utöver husets väggs hörn.
    expect(parts.find((part) => part.id === 'S1/side-right')?.outline.length).toBeGreaterThan(8);
  });

  it('kräver sadeltak eller mansardtak som inte är vridet', () => {
    expect(evaluate(designWithExtensions(extension('side-right', { ...FLUSH_PARAMS, isRoofTurned: true }))).errors).toContain('S2:rule.flushNotPossible');
    expect(evaluate(designWithExtensions(extension('side-right', { ...FLUSH_PARAMS, roof: 'hip' }))).errors).toContain('S2:rule.flushNotPossible');
  });

  it('går på gaveln när husets tak är vridet, eftersom taket då lutar ner mot den', () => {
    const design = designWithExtensions(extension('gable-front', FLUSH_PARAMS));
    const host = design.root.children[0];
    if (host) host.params = { ...host.params, isRoofTurned: true };
    expect(evaluate(design).errors).not.toContain('S2:rule.flushNotPossible');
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

  it('kan inte stå utanför gaveln, på husets del av väggen', () => {
    const flush = extension('side-right', FLUSH_PARAMS);
    flush.children = [windowOn('gable-front', { width: 20, height: 25, sillHeight: 40 }, 60)];
    expect(evaluate(designWithExtensions(flush)).errors.some((error) => error.startsWith('F1:'))).toBe(true);
  });
});

describe('kryssrutan I liv med husets vägg', () => {
  const flushFieldOn = (design: Design) =>
    placeInstances(design, gingerbreadDomain)
      .filter((placed) => placed.instance.id === 'S2')
      .flatMap((placed) =>
        placed.sockets
          .filter((socket) => !isBesideSocketId(socket.id) && socket.partParams?.some((param) => param.key === 'isFlush'))
          .map((socket) => socket.id),
      );

  it('finns på tillbyggnadens gavel bara där den kan stå i liv med väggen', () => {
    expect(flushFieldOn(designWithExtensions(extension('side-right', EXTENSION_PARAMS)))).toEqual(['gable-front']);
    expect(flushFieldOn(designWithExtensions(extension('gable-front', EXTENSION_PARAMS)))).toEqual([]);
    expect(flushFieldOn(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, roof: 'hip' })))).toEqual([]);
    expect(flushFieldOn(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, roof: 'mansard' })))).toEqual(['gable-front']);
  });

  it('finns kvar när den är ikryssad, så att krysset går att ta bort', () => {
    expect(flushFieldOn(designWithExtensions(extension('gable-front', FLUSH_PARAMS)))).toEqual(['gable-front']);
  });

  it('döljer långväggarna och deras Längd när den är ikryssad, och längden kommer tillbaka utan kryss', () => {
    const wallIdsOf = (params: Record<string, unknown>) =>
      placeInstances(designWithExtensions(extension('side-right', params)), gingerbreadDomain)
        .find((placed) => placed.instance.id === 'S2')
        ?.sockets.filter((socket) => !isBesideSocketId(socket.id) && socket.partParams !== undefined)
        .map((socket) => socket.id);
    expect(wallIdsOf(FLUSH_PARAMS)).toEqual(['gable-front']);
    expect(wallIdsOf({ ...FLUSH_PARAMS, isFlush: false })).toEqual(expect.arrayContaining(['side-left', 'side-right']));
  });
});

describe('Längd i panelen', () => {
  it('står på långväggarna och inte på sektionen, men på verandan', () => {
    expect(describeParams(sectionParams).find((field) => field.key === 'depth')?.meta.isShownAtPart).toBe(true);
    expect(describeParams(verandaParams).find((field) => field.key === 'depth')?.meta.isShownAtPart).toBe(false);
  });
});
