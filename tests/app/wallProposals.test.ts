import { describe, expect, it } from 'vitest';
import { computeWallProposals } from '../../src/app/rules/wallProposals';
import { addProposedChild, addProposedInstance } from '../../src/core/rules/addProposedChild';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';
import { doorOn } from '../domains/openingFixtures';

describe('knapparna under en vägg, räknade vid sidan av', () => {
  it('ger sektion, fönster, dörr, veranda och balkong på en tom vägg, men ingen skorsten', () => {
    const result = computeWallProposals({ id: 7, design: designWithExtensions(), parentId: 'S1', socketId: 'gable-front' }, gingerbreadDomain, (key) => key);
    expect(result).toMatchObject({ requestId: 7, wallKey: 'S1|gable-front' });
    expect(result.states.map((state) => [state.objectTypeId, state.canAdd])).toEqual([
      ['gb.section', true],
      ['gb.window', true],
      ['gb.door', true],
      ['gb.veranda', true],
      ['gb.balcony', true],
    ]);
  });

  it('säger varför en andra dörr inte går', () => {
    const result = computeWallProposals(
      { id: 1, design: designWithExtensions(doorOn('gable-front')), parentId: 'S1', socketId: 'gable-front' },
      gingerbreadDomain,
      (key) => key,
    );
    expect(result.states.find((state) => state.objectTypeId === 'gb.door')).toEqual({
      objectTypeId: 'gb.door',
      canAdd: false,
      blockingMessage: 'rule.oneDoorPerWall',
    });
  });

  it('ger det färdiga objektet, samma som när det läggs till på huvudtråden', () => {
    const design = designWithExtensions();
    const result = computeWallProposals({ id: 2, design, parentId: 'S1', socketId: 'roof-right' }, gingerbreadDomain, (key) => key);
    const dormer = result.states.find((state) => state.objectTypeId === 'gb.dormer')?.instance;
    const added = addProposedChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'roof-right', objectTypeId: 'gb.dormer' });
    // Kupan får sitt fönster direkt (`startsWith`), så det följer med i förslaget.
    expect(dormer?.children.map((child) => child.type)).toEqual(['gb.window']);
    expect(addProposedInstance(design, 'S1', dormer!)).toEqual(added);
  });
});
