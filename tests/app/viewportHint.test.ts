import { describe, expect, it } from 'vitest';
import type { HintId } from '../../src/app/state/seenHints';
import { chooseViewportHint, hintUsedBy } from '../../src/app/ui/viewportHint';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

const placed = placeInstances(designWithExtensions(windowOn('side-right')), gingerbreadDomain);
const section = placed.find((entry) => entry.instance.id === 'S1');
const window = placed.find((entry) => entry.instance.id === 'F1');
if (!section || !window) throw new Error('Saknar S1 eller F1');
const windowTarget = { kind: 'object' as const, entry: window };
const sectionTarget = { kind: 'section' as const, entry: section, isRemovable: false };

const seenOnly = (...hints: HintId[]): Record<HintId, boolean> => ({
  view: hints.includes('view'),
  pick: hints.includes('pick'),
  quickAdd: hints.includes('quickAdd'),
  sheet: hints.includes('sheet'),
  arrowMove: hints.includes('arrowMove'),
  arrowResize: hints.includes('arrowResize'),
});

const device = (hasKeyboard: boolean, hasSheet = false, canAddToTarget = false) => ({ hasKeyboard, hasSheet, canAddToTarget });

describe('tipset nertill i 3D-vyn', () => {
  it('visar först hur man vrider och zoomar, även när något är markerat', () => {
    expect(chooseViewportHint(seenOnly(), windowTarget, device(true))).toBe('view');
    expect(chooseViewportHint(seenOnly(), undefined, device(false))).toBe('view');
  });

  it('visar sedan att man kan trycka på en vägg eller på taket, även på pekskärm', () => {
    expect(chooseViewportHint(seenOnly('view'), undefined, device(true))).toBe('pick');
    expect(chooseViewportHint(seenOnly('view'), undefined, device(false))).toBe('pick');
    expect(chooseViewportHint(seenOnly('view'), windowTarget, device(false))).toBe('pick');
    expect(chooseViewportHint(seenOnly('view', 'pick'), undefined, device(true))).toBeUndefined();
  });

  it('visar piltangenterna för det som går att flytta, och sist Skift + pil', () => {
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(true))).toBe('arrowMove');
    expect(chooseViewportHint(seenOnly('view', 'pick', 'arrowMove'), windowTarget, device(true))).toBe('arrowResize');
    expect(chooseViewportHint(seenOnly('view', 'pick', 'arrowMove', 'arrowResize'), windowTarget, device(true))).toBeUndefined();
  });

  it('visar piltangenterna före tipset om att trycka när något redan är markerat från panelen', () => {
    expect(chooseViewportHint(seenOnly('view'), windowTarget, device(true))).toBe('arrowMove');
    expect(chooseViewportHint(seenOnly('view', 'arrowMove', 'arrowResize'), windowTarget, device(true))).toBe('pick');
  });

  it('visar Skift + pil direkt för det som bara kan ändra storlek, t.ex. en vägg', () => {
    const socket = section.sockets.find((candidate) => candidate.id === 'side-right');
    if (!socket) throw new Error('Saknar side-right');
    expect(chooseViewportHint(seenOnly('view', 'pick'), { kind: 'socket', entry: section, socket }, device(true))).toBe('arrowResize');
  });

  it('visar inget tips om piltangenterna för sektionen som bara står öppen, t.ex. när sidan laddas', () => {
    expect(chooseViewportHint(seenOnly('view'), sectionTarget, device(true))).toBe('pick');
    expect(chooseViewportHint(seenOnly('view', 'pick'), sectionTarget, device(true))).toBeUndefined();
  });

  it('visar inga tips om piltangenterna utan tangentbord eller utan något markerat', () => {
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(false))).toBeUndefined();
    expect(chooseViewportHint(seenOnly('view', 'pick'), undefined, device(true))).toBeUndefined();
  });

  it('visar först snabbmenyn när en vägg är vald och något kan läggas till', () => {
    const socket = section.sockets.find((candidate) => candidate.id === 'side-right');
    if (!socket) throw new Error('Saknar side-right');
    const wallTarget = { kind: 'socket' as const, entry: section, socket };
    expect(chooseViewportHint(seenOnly('view', 'pick'), wallTarget, device(true, false, true))).toBe('quickAdd');
    expect(chooseViewportHint(seenOnly('view', 'pick'), wallTarget, device(false, true, true))).toBe('quickAdd');
    expect(chooseViewportHint(seenOnly('view', 'pick', 'quickAdd'), wallTarget, device(true, false, true))).toBe('arrowResize');
    expect(chooseViewportHint(seenOnly('view', 'pick'), wallTarget, device(true, false, false))).toBe('arrowResize');
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(true, false, true))).toBe('arrowMove');
  });

  it('visar i mobilen att man fäller upp arket för att ändra det markerade', () => {
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(false, true))).toBe('sheet');
    expect(chooseViewportHint(seenOnly('view'), windowTarget, device(false, true))).toBe('sheet');
    expect(chooseViewportHint(seenOnly('view', 'pick', 'sheet'), windowTarget, device(false, true))).toBeUndefined();
  });

  it('visar inte tipset om arket utan något att ändra, utan ark eller med tangentbord', () => {
    expect(chooseViewportHint(seenOnly('view', 'pick'), undefined, device(false, true))).toBeUndefined();
    expect(chooseViewportHint(seenOnly('view', 'pick'), sectionTarget, device(false, true))).toBeUndefined();
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(false, false))).toBeUndefined();
    expect(chooseViewportHint(seenOnly('view', 'pick'), windowTarget, device(true, true))).toBe('arrowMove');
  });

  it('räknar ett steg med Skift som storlek och annars som flytt', () => {
    expect(hintUsedBy({ kind: 'resize', dimension: 'width', direction: 1 })).toBe('arrowResize');
    expect(hintUsedBy({ kind: 'move-up', direction: 1 })).toBe('arrowMove');
  });
});
