import { beforeEach, describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { findInstance } from '../../src/core/model/instanceTree';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { chooseMarkedSteps } from '../../src/app/ui/arrowKeyShortcut';
import { describeHighlight } from '../../src/app/ui/selectionHighlight';
import { describeMarkedTargets, listCopyableIds } from '../../src/app/ui/selectionTarget';
import { uiStrings } from '../../src/app/ui/strings.sv';
import { isAddingToSelection } from '../../src/app/three/selectionClick';
import { useDesignStore } from '../../src/app/state/designStore';
import { designWithExtensions, extension } from '../domains/extensionFixtures';
import { doorOn, windowOn } from '../domains/openingFixtures';

const tower = { ...extension('side-right'), children: [windowOn('gable-front', {}, 0, 'S2:F1')] };
const design = designWithExtensions(windowOn('side-left', {}, -40, 'F1'), windowOn('side-left', {}, 40, 'F2'), doorOn('gable-front'), tower);
const placed = placeInstances(design, gingerbreadDomain);
const front = { position: [0, 100, 500] as [number, number, number], target: [0, 0, 0] as [number, number, number] };

describe('flera markerade objekt', () => {
  it('markeras med Ctrl-klick, Cmd-klick på Mac och Shift-klick', () => {
    const plain = { ctrlKey: false, metaKey: false, shiftKey: false };
    expect(isAddingToSelection(plain)).toBe(false);
    expect(isAddingToSelection({ ...plain, ctrlKey: true })).toBe(true);
    expect(isAddingToSelection({ ...plain, metaKey: true })).toBe(true);
    expect(isAddingToSelection({ ...plain, shiftKey: true })).toBe(true);
  });

  it('gäller bara när fler än ett är markerat, i husets ordning, och vet vad som sitter i ett annat markerat', () => {
    expect(describeMarkedTargets(placed, ['F1'])).toBeUndefined();
    const targets = describeMarkedTargets(placed, ['S2:F1', 'S2', 'F1']);
    expect(targets?.map((target) => [target.kind, target.entry.instance.id, target.isInsideMarked])).toEqual([
      ['object', 'F1', false],
      ['section', 'S2', false],
      ['object', 'S2:F1', true],
    ]);
  });

  it('flyttar alla, även olika sorter, men inte det som följer med ett markerat torn', () => {
    const steps = chooseMarkedSteps({ kind: 'move-across', screenDirection: 1 }, describeMarkedTargets(placed, ['S2', 'S2:F1', 'D1'])!, front);
    expect(steps?.map((step) => step.instanceId).sort()).toEqual(['D1', 'S2']);
  });

  it('ändrar storleken bara när alla markerade är av samma sort', () => {
    const resize = { kind: 'resize', dimension: 'width', direction: 1 } as const;
    expect(chooseMarkedSteps(resize, describeMarkedTargets(placed, ['F1', 'F2'])!, front)).toEqual([
      { kind: 'param', instanceId: 'F1', key: 'width', direction: 1 },
      { kind: 'param', instanceId: 'F2', key: 'width', direction: 1 },
    ]);
    expect(chooseMarkedSteps(resize, describeMarkedTargets(placed, ['F1', 'D1'])!, front)).toBeUndefined();
  });

  it('visas hela med sina fönsterhål i 3D-vyn', () => {
    const parts = buildParts(design, gingerbreadDomain);
    const highlight = describeHighlight(placed, parts, { openInstanceId: 'F2', markedInstanceIds: ['F1', 'F2'] });
    expect([...highlight.pickInstanceIds]).toEqual(['F1', 'F2']);
    expect([...highlight.partIds].every((id) => parts.find((part) => part.id === id)?.sourceInstanceId.startsWith('F'))).toBe(true);
  });

  it('kopieras bara när alla sitter på samma vägg, med det som sitter på ett markerat torn', () => {
    expect(listCopyableIds(describeMarkedTargets(placed, ['F1', 'F2'])!)).toEqual(['F1', 'F2']);
    expect(listCopyableIds(describeMarkedTargets(placed, ['F1', 'D1'])!)).toBeUndefined();
    expect(listCopyableIds(describeMarkedTargets(placed, ['S2', 'S2:F1'])!)).toEqual(['S2']);
  });

  it('räknas upp i snabbvalen och i frågan före Ta bort', () => {
    expect(uiStrings.markedNames(['Fönster 1', 'Fönster 2', 'Dörr 1'])).toBe('Fönster 1, fönster 2 och dörr 1');
    expect(uiStrings.removeMarkedQuestion(['Fönster 1', 'Dörr 2'])).toBe('Vill du ta bort fönster 1 och dörr 2?');
    expect(uiStrings.removeMarkedQuestion(['A', 'B', 'C', 'D'])).toBe('Vill du ta bort de 4 markerade?');
    expect(uiStrings.copiedMany(uiStrings.markedNames(['Fönster 1', 'Fönster 2']))).toBe('Fönster 1 och fönster 2 är kopierade.');
  });
});

describe('markeringen i designStore', () => {
  const store = useDesignStore;
  beforeEach(() => store.getState().replaceDesign(design));

  it('börjar med det som var valt, lägger till och tar bort, och öppnar det senaste', () => {
    store.getState().toggleMarked('F2', 'F1');
    expect(store.getState().markedInstanceIds).toEqual(['F1', 'F2']);
    expect(store.getState().focusedInstance?.instanceId).toBe('F2');
    store.getState().toggleMarked('D1');
    expect(store.getState().markedInstanceIds).toEqual(['F1', 'F2', 'D1']);
    store.getState().toggleMarked('D1');
    expect(store.getState().markedInstanceIds).toEqual(['F1', 'F2']);
    store.getState().toggleMarked('F2');
    // Ett enda kvar är ett vanligt val.
    expect(store.getState().markedInstanceIds).toEqual([]);
    expect(store.getState().focusedInstance?.instanceId).toBe('F1');
  });

  it('släpps när något annat väljs eller öppnas i panelen', () => {
    store.getState().toggleMarked('F2', 'F1');
    store.getState().setOpenInstanceId('F2');
    expect(store.getState().markedInstanceIds).toEqual(['F1', 'F2']);
    store.getState().setOpenInstanceId('D1');
    expect(store.getState().markedInstanceIds).toEqual([]);
    store.getState().toggleMarked('F2', 'F1');
    store.getState().selectSocket(undefined);
    expect(store.getState().markedInstanceIds).toEqual([]);
  });

  it('tar bort alla markerade i ett steg som går att ångra', () => {
    store.getState().removeChildren(['F1', 'D1']);
    const root = store.getState().design.root;
    expect(findInstance(root, 'D1')).toBeUndefined();
    // F2 numreras om till fönster 1 på S1 när F1 tas bort.
    expect(findInstance(root, 'S1:F1')?.attachment?.u).toBe(40);
    expect(findInstance(root, 'F2')).toBeUndefined();
    store.getState().undo();
    expect(store.getState().design).toEqual(design);
  });

  it('kopierar flera och klistrar in dem på en annan vägg i ett steg', () => {
    store.getState().copyInstances(['F1', 'F2']);
    expect(store.getState().pasteInto({ parentId: 'S1', socketId: 'gable-back' })).toBe(true);
    const copies = ['S1:F1', 'S1:F2'].map((id) => findInstance(store.getState().design.root, id)?.attachment);
    expect(copies.map((attachment) => attachment?.socketId)).toEqual(['gable-back', 'gable-back']);
    // Kopiorna står markerade, så att de kan flyttas tillsammans.
    expect(store.getState().markedInstanceIds).toEqual(['S1:F1', 'S1:F2']);
    store.getState().undo();
    expect(store.getState().design).toEqual(design);
  });

  it('ändrar ett fält på alla markerade av samma sort, som ett steg att ångra', () => {
    store.getState().toggleMarked('F2', 'F1');
    store.getState().toggleMarked('D1');
    store.getState().setParam('F2', 'width', 25);
    const root = store.getState().design.root;
    expect(['F1', 'F2'].map((id) => findInstance(root, id)?.params.width)).toEqual([25, 25]);
    expect(findInstance(root, 'D1')?.params.width).toBe(35);
    store.getState().undo();
    expect(store.getState().design).toEqual(design);
  });

  it('ändrar bara det öppna fältets objekt när inget annat är markerat', () => {
    store.getState().setParam('F1', 'width', 25);
    expect(findInstance(store.getState().design.root, 'F2')?.params.width).toBe(30);
  });

  it('följer med när id:n byts efter en borttagning', () => {
    store.getState().toggleMarked('S2', 'F2');
    store.getState().removeChild('F1');
    expect(store.getState().markedInstanceIds).toEqual(['S1:F1', 'S2']);
  });
});
