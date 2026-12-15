import { describe, expect, it } from 'vitest';
import type { Design, Instance } from '../../src/core/model/design';
import { addChildInstance } from '../../src/core/model/instanceTree';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { findAllowedParamRange, proposeChild, SNAP_STEP_MM } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions, extension, EXTENSION_PARAMS, HOST_PARAMS } from './extensionFixtures';
import { beside, BLOCK_PARAMS, houseWithTower, TOWER_PARAMS } from './neighborFixtures';
import { doorOn, windowOn } from './openingFixtures';
import { OPENING_MARGIN_MM } from '../../src/domains/gingerbread/objects/openings/wallOpening';
import { PROPOSAL_SPACING_MM } from '../../src/domains/gingerbread/objects/clearance';

function errorsFor(design: Design, instanceId: string): string[] {
  return evaluateDesign(design, gingerbreadDomain, (key) => key)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

/** Hel vägg mellan två öppningar bredvid varandra på samma vägg, ur deras lägen och bredder. */
function gapBetween(a: Instance, b: Instance): number {
  const halfWidth = (instance: Instance) => (instance.params.width as number) / 2;
  return Math.abs((a.attachment?.u ?? 0) - (b.attachment?.u ?? 0)) - halfWidth(a) - halfWidth(b);
}

/** Huset med fönster och dörrar på huvudhuset S1, efter eventuella tillbyggnader. */
function houseWithOpenings(...openings: ReturnType<typeof windowOn>[]): Design {
  return designWithExtensions(...openings);
}

describe('regler för fönster och dörrar', () => {
  it('kräver 5 mm hel vägg mot väggens kanter', () => {
    expect(OPENING_MARGIN_MM).toBe(5);
    expect(errorsFor(houseWithOpenings(windowOn('side-right')), 'F1')).toEqual([]);
    // Fönstret är 40 mm högt och väggen 100 mm: överkanten får vara högst 95 mm.
    expect(errorsFor(houseWithOpenings(windowOn('side-right', { sillHeight: 5 })), 'F1')).toEqual([]);
    expect(errorsFor(houseWithOpenings(windowOn('side-right', { sillHeight: 55 })), 'F1')).toEqual([]);
    expect(errorsFor(houseWithOpenings(windowOn('side-right', { sillHeight: 56 })), 'F1')).toEqual(['rule.windowOnWall']);
    // Långväggen är 172 mm (kortad mellan gavlarna) och fönstret 30 mm brett.
    expect(errorsFor(houseWithOpenings(windowOn('side-right', {}, 66)), 'F1')).toEqual([]);
    expect(errorsFor(houseWithOpenings(windowOn('side-right', {}, 67)), 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('mäter kanten runt fönstrets form, så att en halvmåne och ett runt fönster kan sitta högt i gaveln', () => {
    // En halvmåne och ett runt fönster kommer högre upp i gaveln än ett fyrkantigt fönster lika stort (120 mm nedan).
    const halfMoon = (sillHeight: number) => houseWithOpenings(windowOn('gable-front', { shape: 'halfMoon', width: 40, sillHeight }));
    expect(errorsFor(halfMoon(130), 'F1')).toEqual([]);
    expect(errorsFor(halfMoon(135), 'F1')).toEqual(['rule.windowOnWall']);
    const circle = (sillHeight: number) => houseWithOpenings(windowOn('gable-front', { shape: 'circle', width: 30, sillHeight }));
    expect(errorsFor(circle(125), 'F1')).toEqual([]);
    expect(errorsFor(circle(130), 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('kräver fortfarande 5 mm vägg runt ett fyrkantigt fönsters hörn mot gaveln', () => {
    const rect = (sillHeight: number) => houseWithOpenings(windowOn('gable-front', { width: 40, height: 20, sillHeight }));
    expect(errorsFor(rect(120), 'F1')).toEqual([]);
    expect(errorsFor(rect(125), 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('kräver 5 mm mellan två öppningar', () => {
    // Fönstren är 30 mm breda, så 35 mm mellan mitten ger 5 mm vägg.
    const near = houseWithOpenings(windowOn('side-right'), windowOn('side-right', {}, 34, 'F2'));
    expect(errorsFor(near, 'F2')).toEqual(['rule.windowOnWall']);
    const apart = houseWithOpenings(windowOn('side-right'), windowOn('side-right', {}, 35, 'F2'));
    expect(errorsFor(apart, 'F2')).toEqual([]);
  });

  it('låter inte fönsterluckor gå in i varandra', () => {
    const touching = houseWithOpenings(windowOn('side-right', { hasShutters: true }, -30), windowOn('side-right', { hasShutters: true }, 30, 'F2'));
    expect(errorsFor(touching, 'F2')).toEqual([]);
    const overlapping = houseWithOpenings(windowOn('side-right', { hasShutters: true }, -30), windowOn('side-right', { hasShutters: true }, 25, 'F2'));
    expect(errorsFor(overlapping, 'F2')).toEqual(['rule.windowOnWall']);
  });

  it('tillåter bara en dörr per vägg', () => {
    const design = houseWithOpenings(doorOn('side-right', {}, -40), doorOn('side-right', {}, 40, 'D2'));
    expect(errorsFor(design, 'D1')).toEqual([]);
    expect(errorsFor(design, 'D2')).toEqual(['rule.oneDoorPerWall']);
  });

  it('går inte i öppningen där en tillbyggnad möter väggen', () => {
    const design = houseWithOpenings(extension('side-right'), windowOn('side-right', { sillHeight: 20, height: 20 }));
    expect(errorsFor(design, 'F1')).toEqual(['rule.windowOnWall']);
  });

  it('går i väggen där en högre sektion står bredvid, som ett hål in i den, och en bit därifrån', () => {
    // Tornets vägg och husets vägg är en bit, så fönstret blir ett hål från huset in i tornet.
    const behindTower = houseWithTower(TOWER_PARAMS);
    behindTower.root.children[0]?.children.push(windowOn('side-right'));
    expect(errorsFor(behindTower, 'F1')).toEqual([]);
    const longHouse = houseWithTower(TOWER_PARAMS);
    const host = longHouse.root.children[0];
    if (!host) throw new Error('Saknar huset');
    host.params = { ...HOST_PARAMS, depth: 300 };
    host.children.push(windowOn('side-right', {}, 100));
    expect(errorsFor(longHouse, 'F1')).toEqual([]);
  });

  it('kan sitta i tornets vägg som står mot det lägre huset ovanför husets tak', () => {
    const design = houseWithTower(TOWER_PARAMS);
    const tower = design.root.children[0]?.children[0];
    if (!tower) throw new Error('Saknar tornet');
    tower.children = [windowOn('gable-back', { sillHeight: 160, height: 20, width: 20 })];
    expect(errorsFor(design, 'F1')).toEqual([]);
  });
});

describe('förslag för fönster och dörrar', () => {
  it('föreslår ett andra fönster lika stort bredvid det första', () => {
    let design = designWithExtensions();
    const first = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    design = { ...design, root: addChildInstance(design.root, 'S1', first.instance) };
    const second = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    expect(second.violations).toEqual([]);
    expect(second.instance.params).toEqual(first.instance.params);
    expect(Math.abs(second.instance.attachment?.u ?? 0)).toBeGreaterThan(0);
  });

  it('föreslår ett första fönster utan spröjs', () => {
    const proposal = proposeChild(designWithExtensions(), gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    expect(proposal.instance.params.mullions).toBe('none');
  });

  it('ger ett nytt fönster samma värden som det senast skapade på sektionen, även på en annan vägg', () => {
    const style = { width: 35, height: 45, sillHeight: 25, shape: 'arch', mullions: 'four', hasShutters: true };
    const design = designWithExtensions(windowOn('side-right', { width: 20, height: 20 }, -60, 'F1'), windowOn('side-right', style, 0, 'F2'));
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-left', objectTypeId: 'gb.window' });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toEqual(style);
  });

  it('ger det första fönstret på en tillbyggnad samma värden som fönstren på huset, men tillbyggnadens egna fönster går före', () => {
    const style = { width: 25, height: 35, sillHeight: 20, shape: 'arch', mullions: 'four', hasShutters: false };
    const host = windowOn('side-left', style, 0, 'F1');
    const tallExtension = extension('side-right', { ...EXTENSION_PARAMS, wallHeight: 80, depth: 100 });
    const firstOnExtension = proposeChild(designWithExtensions(host, tallExtension), gingerbreadDomain, {
      parentId: 'S2',
      socketId: 'side-right',
      objectTypeId: 'gb.window',
    });
    expect(firstOnExtension.violations).toEqual([]);
    expect(firstOnExtension.instance.params).toEqual(style);

    const own = { ...style, width: 20, shape: 'rect' };
    const withOwn = designWithExtensions(host, { ...tallExtension, children: [windowOn('side-right', own, 0, 'F2')] });
    const second = proposeChild(withOwn, gingerbreadDomain, { parentId: 'S2', socketId: 'side-left', objectTypeId: 'gb.window' });
    expect(second.instance.params).toEqual(own);
  });

  it('behåller förra fönstrets form, spröjs och luckor när storleken inte ryms', () => {
    const design = designWithExtensions(windowOn('side-right', { width: 135, height: 60, sillHeight: 10, shape: 'arch', mullions: 'four' }));
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: 'gb.window' });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toMatchObject({ shape: 'arch', mullions: 'four', hasShutters: false });
    expect(proposal.instance.params.width).toBeLessThan(135);
  });

  it('lägger ett lika stort fönster ovanför det första när det inte ryms bredvid', () => {
    const wide = { width: 120, height: 20, sillHeight: 10, shape: 'rect', mullions: 'none', hasShutters: false };
    const proposal = proposeChild(designWithExtensions(windowOn('side-right', wide)), gingerbreadDomain, {
      parentId: 'S1',
      socketId: 'side-right',
      objectTypeId: 'gb.window',
    });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toMatchObject({ width: 120, height: 20 });
    // Minst 5 mm hel vägg mellan fönstren.
    expect(proposal.instance.params.sillHeight).toBeGreaterThanOrEqual(wide.sillHeight + wide.height + OPENING_MARGIN_MM);
  });

  it('lägger ett nytt fönster minst 10 mm från dörren, och en ny dörr minst 10 mm från fönstret (ägarens önskan)', () => {
    const window = proposeChild(designWithExtensions(doorOn('side-right')), gingerbreadDomain, {
      parentId: 'S1',
      socketId: 'side-right',
      objectTypeId: 'gb.window',
    });
    expect(window.violations).toEqual([]);
    expect(gapBetween(window.instance, doorOn('side-right'))).toBeGreaterThanOrEqual(PROPOSAL_SPACING_MM);

    const door = proposeChild(designWithExtensions(windowOn('side-right')), gingerbreadDomain, {
      parentId: 'S1',
      socketId: 'side-right',
      objectTypeId: 'gb.door',
    });
    expect(door.violations).toEqual([]);
    expect(gapBetween(door.instance, windowOn('side-right'))).toBeGreaterThanOrEqual(PROPOSAL_SPACING_MM);

    // Lägena snäpper i steg om 5 mm, så avståndet blir högst 5 mm mer än 10 mm.
    expect(gapBetween(window.instance, doorOn('side-right'))).toBeLessThan(PROPOSAL_SPACING_MM + SNAP_STEP_MM);
    expect(gapBetween(door.instance, windowOn('side-right'))).toBeLessThan(PROPOSAL_SPACING_MM + SNAP_STEP_MM);
  });

  it('lägger ett andra lika stort fönster 10 mm från det första', () => {
    for (const width of [25, 30, 35]) {
      const first = windowOn('side-right', { width });
      const proposal = proposeChild(designWithExtensions(first), gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
      expect(proposal.instance.params.width).toBe(width);
      expect(gapBetween(proposal.instance, first)).toBe(PROPOSAL_SPACING_MM);
    }
  });

  it('lägger ett lika stort fönster närmare än 10 mm när det bara ryms så', () => {
    // Väggen är 100 mm hög: över det första fönstret ryms ett lika högt med 5 mm vägg emellan, men inte med 10 mm.
    const wide = { width: 120, height: 40, sillHeight: 10, shape: 'rect', mullions: 'none', hasShutters: false };
    const proposal = proposeChild(designWithExtensions(windowOn('side-right', wide)), gingerbreadDomain, {
      parentId: 'S1',
      socketId: 'side-right',
      objectTypeId: 'gb.window',
    });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toMatchObject({ width: 120, height: 40, sillHeight: wide.sillHeight + wide.height + OPENING_MARGIN_MM });
  });

  it('lägger ett fönster ovanför dörren när det inte ryms bredvid den', () => {
    const design = designWithExtensions(doorOn('gable-front', { width: 90, height: 70 }));
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: 'gb.window' });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params.sillHeight).toBeGreaterThanOrEqual(70 + OPENING_MARGIN_MM);
  });

  it('föreslår en dörr som slutar i samma höjd som fönstret som skulle föreslås', () => {
    const design = designWithExtensions();
    const window = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' }).instance.params;
    const door = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: 'gb.door' });
    expect(door.violations).toEqual([]);
    expect(door.instance.params.height).toBe(Number(window.sillHeight) + Number(window.height));
  });

  it('föreslår en dörr som slutar i överkant på fönstret som sektionen redan har', () => {
    const design = designWithExtensions(windowOn('side-right', { width: 30, height: 35, sillHeight: 40 }));
    const door = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: 'gb.door' });
    expect(door.violations).toEqual([]);
    expect(door.instance.params.height).toBe(75);
  });

  it('föreslår ett första fönster som slutar i överkant på dörren', () => {
    const design = designWithExtensions(doorOn('gable-front', { height: 75 }));
    const window = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' });
    expect(window.violations).toEqual([]);
    expect(Number(window.instance.params.sillHeight) + Number(window.instance.params.height)).toBe(75);
  });

  it('säger varför en andra dörr inte går att lägga till', () => {
    const design = designWithExtensions(doorOn('gable-front'));
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: 'gb.door' }, (key) => key);
    expect(proposal.blockingMessage).toBe('rule.oneDoorPerWall');
  });

  it('lägger inte en ny sektion så att ett fönster som redan finns hamnar i ett hål', () => {
    const design = designWithExtensions(windowOn('side-right', { width: 100, sillHeight: 20, height: 30 }));
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.section' });
    expect(proposal.violations).toEqual([]);
    // Tillbyggnaden skulle ta upp en öppning över fönstret, så den föreslås bredvid, lägre än huset.
    expect(proposal.instance.attachment?.socketId).toBe('beside-side-right');
    expect(errorsFor({ ...design, root: addChildInstance(design.root, 'S1', proposal.instance) }, 'F1')).toEqual([]);
  });

  it('låter inte väggen bli så smal att dörren inte ryms', () => {
    // Dörren är 70 mm bred och behöver 5 mm vägg på var sida.
    const design = designWithExtensions(doorOn('gable-front', { width: 70 }));
    const range = findAllowedParamRange(design, gingerbreadDomain, {
      instanceId: 'S1',
      param: 'width',
      current: HOST_PARAMS.width,
      step: 5,
      min: 60,
      max: 400,
    });
    expect(range.min).toBe(80);
  });
});

it('fönster i en lägre sektion bredvid går inte i väggen som huset står för', () => {
  const block = { ...BLOCK_PARAMS, wallHeight: 40 };
  const design = designWithExtensions(beside('S2', 'beside-side-right', block, [windowOn('gable-back', { width: 20, height: 15, sillHeight: 15 }, 0, 'F1')]));
  expect(errorsFor(design, 'F1')).toEqual(['rule.windowOnWall']);
  const front = designWithExtensions(beside('S2', 'beside-side-right', block, [windowOn('gable-front', { width: 20, height: 15, sillHeight: 15 }, 0, 'F1')]));
  expect(errorsFor(front, 'F1')).toEqual([]);
});
