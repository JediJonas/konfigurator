import { describe, expect, it } from 'vitest';
import { signedArea } from '../../src/core/geometry/polygon';
import type { Design } from '../../src/core/model/design';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { addProposedChild } from '../../src/core/rules/addProposedChild';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';
import { listBaysBetween, listFrontBays, MAX_BAY_MM, POST_WIDTH_MM } from '../../src/domains/gingerbread/objects/veranda/verandaFrame';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';
import { doorOn, windowOn } from './openingFixtures';
import { CLEARANCE_MM } from '../../src/domains/gingerbread/objects/clearance';
import { partById } from './roofFixtures';
import { STANDARD_ENTRANCE_WIDTH_MM, VERANDA_MIN_WIDTH_MM, verandaParams } from '../../src/domains/gingerbread/objects/veranda/verandaParams';
import { findAllowedParamRange } from '../../src/core/rules/placement';
import { verandaOn } from './verandaFixtures';

const keyAsLabel = (key: string) => key;

function errorKeys(design: Design, instanceId: string): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

function area(outline: readonly { x: number; y: number }[]): number {
  return Math.abs(signedArea(outline));
}

describe('veranda', () => {
  const design = designWithExtensions(verandaOn('side-right'));
  const parts = buildParts(design, gingerbreadDomain);
  const own = parts.filter((part) => part.sourceInstanceId === 'V1');

  it('har tre sidor och tak men ingen vägg mot huset, och byggs efter husets tak', () => {
    expect(own.map((part) => [part.id, part.labelKey])).toEqual([
      ['V1/side-right', 'part.verandaSide'],
      ['V1/side-left', 'part.verandaSide'],
      ['V1/gable-front', 'part.verandaFront'],
      ['V1/roof', 'part.roofSlope'],
    ]);
    const roofStep = partById(parts, 'S1/roof-right').buildStep;
    expect(own.every((part) => part.buildStep > roofStep)).toBe(true);
  });

  it('tar inget hål i väggen bakom sig', () => {
    const without = buildParts(designWithExtensions(), gingerbreadDomain);
    const wall = partById(parts, 'S1/side-right');
    expect(wall.holes).toEqual([]);
    expect(area(wall.outline)).toBeCloseTo(area(partById(without, 'S1/side-right').outline), 6);
  });

  it('har öppningar mellan stolparna ovanför räcket på sidorna', () => {
    for (const id of ['V1/side-right', 'V1/side-left']) {
      const side = partById(parts, id);
      expect(side.holes).toHaveLength(1);
      const ys = side.holes[0]?.map((point) => point.y) ?? [];
      expect(Math.min(...ys)).toBeCloseTo(25);
    }
  });

  it('har en ingång i mitten av framsidan, öppen ner till golvet', () => {
    const front = partById(parts, 'V1/gable-front');
    // Två fält med räcke blir hål, och ingången blir ett urtag i nederkanten.
    expect(front.holes).toHaveLength(2);
    const bottom = front.outline.filter((point) => Math.abs(point.y) < 1e-6).map((point) => point.x);
    expect(bottom).toHaveLength(4);
    const sorted = [...bottom].sort((a, b) => a - b);
    expect((sorted[2] ?? 0) - (sorted[1] ?? 0)).toBeCloseTo(STANDARD_ENTRANCE_WIDTH_MM);
  });

  it('har en bredare ingång när fältet säger det', () => {
    const wide = buildParts(designWithExtensions(verandaOn('side-right', { entranceWidth: 50 })), gingerbreadDomain);
    const bottom = partById(wide, 'V1/gable-front')
      .outline.filter((point) => Math.abs(point.y) < 1e-6)
      .map((point) => point.x)
      .sort((a, b) => a - b);
    expect((bottom[2] ?? 0) - (bottom[1] ?? 0)).toBeCloseTo(50);
  });

  it('har räcke hela vägen fram när ingångens bredd är 0', () => {
    const closed = buildParts(designWithExtensions(verandaOn('side-right', { entranceWidth: 0 })), gingerbreadDomain);
    const front = partById(closed, 'V1/gable-front');
    expect(front.outline).toHaveLength(4);
    expect(front.holes.length).toBeGreaterThan(0);
  });

  it('har bara stolpar och bjälke när räckets höjd är 0', () => {
    const open = buildParts(designWithExtensions(verandaOn('side-right', { railingHeight: 0 })), gingerbreadDomain);
    for (const id of ['V1/side-right', 'V1/side-left', 'V1/gable-front']) {
      expect(partById(open, id).holes).toEqual([]);
      expect(partById(open, id).outline.length).toBeGreaterThan(4);
    }
  });

  it('har inga fel som den står', () => {
    expect(errorKeys(design, 'V1')).toEqual([]);
  });

  it('får sadeltak med vinkelränna mot husets tak, utan fel', () => {
    const gable = designWithExtensions(verandaOn('side-right', { roof: 'gable', roofPitch: 45 }));
    expect(errorKeys(gable, 'V1')).toEqual([]);
    const roofs = buildParts(gable, gingerbreadDomain).filter((part) => part.sourceInstanceId === 'V1' && part.id.includes('roof'));
    expect(roofs.map((part) => part.id)).toEqual(['V1/roof-right', 'V1/roof-left']);
  });

  it('är fel när räcket inte lämnar 5 mm öppning under bjälken', () => {
    expect(errorKeys(designWithExtensions(verandaOn('side-right', { wallHeight: 40, railingHeight: 30 })), 'V1')).toEqual(['rule.verandaRailingTooHigh']);
    expect(errorKeys(designWithExtensions(verandaOn('side-right', { wallHeight: 40, railingHeight: 25 })), 'V1')).toEqual([]);
  });

  it('får vara 50 mm bred, smalare än en sektion', () => {
    const narrow = designWithExtensions(verandaOn('side-right', { width: VERANDA_MIN_WIDTH_MM, entranceWidth: VERANDA_MIN_WIDTH_MM - 2 * POST_WIDTH_MM }));
    expect(verandaParams.shape.width.parse(VERANDA_MIN_WIDTH_MM)).toBe(50);
    expect(errorKeys(narrow, 'V1')).toEqual([]);
    expect(buildParts(narrow, gingerbreadDomain).some((part) => part.id === 'V1/gable-front')).toBe(true);
  });

  it('är fel när ingången är bredare än framsidan mellan hörnstolparna', () => {
    expect(errorKeys(designWithExtensions(verandaOn('side-right', { width: 100, entranceWidth: 85 })), 'V1')).toEqual(['rule.verandaEntranceTooWide']);
    expect(errorKeys(designWithExtensions(verandaOn('side-right', { width: 100, entranceWidth: 80 })), 'V1')).toEqual([]);
  });

  it('har ett fält för ingången som stannar vid framsidan mellan hörnstolparna', () => {
    const range = findAllowedParamRange(designWithExtensions(verandaOn('side-right', { width: 100, entranceWidth: 30 })), gingerbreadDomain, {
      instanceId: 'V1',
      param: 'entranceWidth',
      current: 30,
      step: 5,
      min: 0,
      max: 400,
    });
    expect(range.max).toBe(100 - 2 * POST_WIDTH_MM);
  });

  it('får inte gå in i en tillbyggnad', () => {
    const both = designWithExtensions(extension('side-right', EXTENSION_PARAMS, 40), verandaOn('side-right', {}, -30));
    expect(errorKeys(both, 'V1')).toContain('rule.verandaOverlaps');
  });
});

describe('väggen bakom verandan', () => {
  it('får ha en dörr och ett fönster mellan sidorna och under taket', () => {
    const design = designWithExtensions(
      verandaOn('side-right', { width: 160, wallHeight: 90 }),
      doorOn('side-right', { height: 70 }),
      windowOn('side-right', { sillHeight: 30 }, 50),
    );
    expect(errorKeys(design, 'D1')).toEqual([]);
    expect(errorKeys(design, 'F1')).toEqual([]);
  });

  it('får ha ett fönster ovanför verandans tak', () => {
    const design = designWithExtensions(verandaOn('side-right', { wallHeight: 45, railingHeight: 15 }), windowOn('side-right', { sillHeight: 75, height: 20 }));
    expect(errorKeys(design, 'F1')).toEqual([]);
  });

  it('får inget fönster där taket möter väggen', () => {
    const design = designWithExtensions(verandaOn('side-right', { wallHeight: 45, railingHeight: 15 }), windowOn('side-right', { sillHeight: 30, height: 30 }));
    expect(errorKeys(design, 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('får inget fönster där en sida står mot väggen', () => {
    const design = designWithExtensions(verandaOn('side-right'), windowOn('side-right', {}, 60));
    expect(errorKeys(design, 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('får inget fönster närmare än 5 mm utanför en sida, så att hörnet mot väggen får kristyr', () => {
    const veranda = verandaOn('side-right', { width: 60 });
    // Smalt och lågt, så att det ryms på väggen och inte når upp till taket, som går ut förbi sidan.
    const narrowWindow = { width: 20, sillHeight: 10, height: 20 };
    const outside = 60 / 2 + narrowWindow.width / 2;
    expect(errorKeys(designWithExtensions(veranda, windowOn('side-right', narrowWindow, -(outside + 2))), 'F1')).toEqual(['rule.windowOnWall']);
    expect(errorKeys(designWithExtensions(veranda, windowOn('side-right', narrowWindow, outside + CLEARANCE_MM)), 'F1')).toEqual([]);
  });

  it('ger verandan felet när den läggs över ett fönster som redan sitter där', () => {
    const design = designWithExtensions(windowOn('side-right', {}, 60), verandaOn('side-right'));
    expect(errorKeys(design, 'V1')).toEqual(['rule.verandaOnWall']);
    expect(errorKeys(design, 'F1')).toEqual([]);
  });
});

describe('stolparna', () => {
  it('står med lika långa fält, inget längre än det längsta', () => {
    const bays = listBaysBetween(0, 300);
    const lengths = bays.map((bay) => bay.end - bay.start);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(MAX_BAY_MM);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeCloseTo(0);
    expect(bays[0]?.start).toBeCloseTo(POST_WIDTH_MM);
    expect(bays.at(-1)?.end).toBeCloseTo(300 - POST_WIDTH_MM);
  });

  it('gör hela framsidan till ingång när den är för smal för fält bredvid ingången', () => {
    expect(listFrontBays(60, STANDARD_ENTRANCE_WIDTH_MM)).toEqual([{ start: POST_WIDTH_MM, end: 60 - POST_WIDTH_MM, isEntrance: true }]);
  });
});

describe('ny veranda', () => {
  it('föreslås mitt på väggen och högre, så att den går över en dörr som redan sitter där', () => {
    let design = simpleHousePreset.create();
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.door' });
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.veranda' });
    const veranda = design.root.children[0]?.children.find((child) => child.type === 'gb.veranda');
    expect(veranda?.attachment?.u).toBe(0);
    expect(veranda?.id).toBe('S1:V1');
    expect(errorKeys(design, 'S1:V1')).toEqual([]);
    expect(errorKeys(design, 'S1:D1')).toEqual([]);
  });
  it('föreslås lägre, under fönstren högt upp, när fönster med luckor står för tätt för sidorna', () => {
    let design = simpleHousePreset.create();
    const house = design.root.children[0];
    if (!house) throw new Error('Mallen saknar sektion');
    // Ägarens hus: luckorna lämnar bara 5 mm vägg mellan fönstren högt upp, så ingen sida ryms där.
    house.params = { width: 210, depth: 280, wallHeight: 155, roof: 'hip', roofPitch: 40 };
    const upper = { width: 25, height: 35, sillHeight: 95, hasShutters: true };
    const lower = { width: 25, height: 50, sillHeight: 25, hasShutters: true };
    house.children = [
      ...[-110, -55, 0, 55, 110].map((u, index) => ({ ...windowOn('side-right', upper, u), id: `S1:F${index + 1}` })),
      ...[-110, 110].map((u, index) => ({ ...windowOn('side-right', lower, u), id: `S1:F${index + 6}` })),
    ];
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.veranda' });
    const veranda = design.root.children[0]?.children.find((child) => child.type === 'gb.veranda');
    expect(veranda?.attachment?.u).toBe(0);
    expect(Number(veranda?.params.wallHeight)).toBeLessThan(95);
    expect(errorKeys(design, 'S1:V1')).toEqual([]);
  });
});

describe('ny dörr bakom en veranda', () => {
  it('hamnar mitt bakom verandan, rakt bakom ingången', () => {
    let design = simpleHousePreset.create();
    const house = design.root.children[0];
    if (!house) throw new Error('Mallen saknar sektion');
    house.children = [{ ...verandaOn('side-right', { wallHeight: 100 }, 60), id: 'S1:V1' }];
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.door' });
    const door = design.root.children[0]?.children.find((child) => child.type === 'gb.door');
    expect(door?.attachment?.u).toBe(60);
    expect(errorKeys(design, door?.id ?? '')).toEqual([]);
  });

  it('blir mindre för att rymmas under en låg veranda i stället för att hamna bredvid den', () => {
    let design = simpleHousePreset.create();
    const house = design.root.children[0];
    if (!house) throw new Error('Mallen saknar sektion');
    house.children = [{ ...verandaOn('side-right', { wallHeight: 70 }, -60), id: 'S1:V1' }];
    design = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.door' });
    const door = design.root.children[0]?.children.find((child) => child.type === 'gb.door');
    expect(door?.attachment?.u).toBe(-60);
    expect(errorKeys(design, door?.id ?? '')).toEqual([]);
  });
});
