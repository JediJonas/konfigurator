import { describe, expect, it } from 'vitest';
import { findInstance } from '../../../src/core/model/instanceTree';
import { pasteInstance } from '../../../src/core/rules/pasteInstance';
import { listViolations } from '../../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { simpleHousePreset } from '../../../src/domains/gingerbread/presets/simpleHouse';
import { dormerOn } from '../../domains/dormerFixtures';
import { designWithExtensions } from '../../domains/extensionFixtures';
import { windowOn } from '../../domains/openingFixtures';

const keyAsLabel = (key: string) => key;
const errorsOf = (design: Parameters<typeof listViolations>[0]) =>
  listViolations(design, gingerbreadDomain, keyAsLabel).filter((violation) => violation.level === 'error');

describe('klistra in en kopia', () => {
  it('lägger ett lika stort fönster bredvid originalet på samma vägg', () => {
    const design = designWithExtensions(windowOn('side-left'));
    const copied = findInstance(design.root, 'F1')!;
    const pasted = pasteInstance(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-left', copied });
    const copy = findInstance(pasted.root, 'S1:F1');
    expect(copy?.params).toEqual(copied.params);
    expect(copy?.attachment?.socketId).toBe('side-left');
    expect(copy?.attachment?.u).not.toBe(0);
    expect(errorsOf(pasted)).toEqual([]);
  });

  it('flyttar kupan med sitt fönster till ett annat takfall med nya id:n', () => {
    // Mallens stora hus, så att kupans framvägg rymmer ett fönster med 10 mm vägg runt sig.
    const dormerWindow = {
      ...windowOn('gable-front'),
      id: 'K1:F1',
      params: { width: 15, height: 15, sillHeight: 10, shape: 'rect', mullions: 'none', hasShutters: false },
    };
    const design = simpleHousePreset.create();
    design.root.children[0]!.children = [{ ...dormerOn('roof-left', { wallHeight: 35 }), children: [dormerWindow] }];
    const copied = findInstance(design.root, 'K1')!;
    const pasted = pasteInstance(design, gingerbreadDomain, { parentId: 'S1', socketId: 'roof-right', copied });
    const copy = findInstance(pasted.root, 'S1:K1');
    expect(copy?.attachment?.socketId).toBe('roof-right');
    expect(copy?.children.map((child) => child.id)).toEqual(['S1:K1:F1']);
  });

  it('lägger fönstret ovanför originalet när det inte ryms bredvid', () => {
    const design = designWithExtensions(windowOn('gable-front', { width: 60, height: 30, sillHeight: 15 }));
    expect(errorsOf(design)).toEqual([]);
    const copied = findInstance(design.root, 'F1')!;
    const pasted = pasteInstance(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', copied });
    const copy = findInstance(pasted.root, 'S1:F1');
    expect(copy?.params).toEqual({ ...copied.params, sillHeight: expect.any(Number) });
    // Minst 10 mm hel vägg mellan fönstren: 15 + 30 + 10.
    expect(copy?.params.sillHeight).toBeGreaterThanOrEqual(55);
    expect(errorsOf(pasted)).toEqual([]);
  });

  it('ändrar inget när kopian inte ryms', () => {
    const design = designWithExtensions(windowOn('side-left'));
    const copied = { ...findInstance(design.root, 'F1')!, params: { ...windowOn('x').params, width: 400 } };
    expect(pasteInstance(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-left', copied })).toBe(design);
  });
});
