import { describe, expect, it } from 'vitest';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { describeSelectionTarget } from '../../src/app/ui/selectionTarget';
import { designWithExtensions, extension } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

describe('snabbvalen i 3D-vyn', () => {
  const design = designWithExtensions(windowOn('side-left'), extension('side-right'));
  const placed = placeInstances(design, gingerbreadDomain);

  it('gäller fönstret som är öppet, före väggen det sitter på', () => {
    const target = describeSelectionTarget(placed, { openInstanceId: 'F1', selectedSocket: { instanceId: 'S1', socketId: 'side-left' } });
    expect(target?.kind).toBe('object');
    expect(target?.entry.instance.id).toBe('F1');
  });

  it('gäller inget efter ett tryck utanför huset', () => {
    expect(describeSelectionTarget(placed, { openInstanceId: 'F1', isOpenInstanceHighlighted: false })).toBeUndefined();
  });

  it('ger väggen med dess första kopplingspunkt, som knapparna i panelen', () => {
    const target = describeSelectionTarget(placed, { selectedSocket: { instanceId: 'S1', socketId: 'side-left' } });
    const firstOnWall = placed
      .find((entry) => entry.instance.id === 'S1')
      ?.sockets.find((socket) => socket.ownerPartId === target?.entry.sockets.find((s) => s.id === 'side-left')?.ownerPartId);
    expect(target?.kind).toBe('socket');
    expect(target?.kind === 'socket' ? target.socket.id : undefined).toBe(firstOnWall?.id);
  });

  it('ger det valda takfallet när taket är utfällt på den öppna sektionen', () => {
    const focusedInstance = { instanceId: 'S2', groupKey: 'group.roof', count: 1 };
    const target = describeSelectionTarget(placed, { focusedInstance, openInstanceId: 'S2', selectedGroupSocket: { instanceId: 'S2', socketId: 'roof-left' } });
    expect(target?.kind === 'socket' ? target.socket.id : undefined).toBe('roof-left');
    expect(describeSelectionTarget(placed, { focusedInstance, openInstanceId: 'S1' })).toBeUndefined();
  });

  it('ger en sektion som sitter på en annan när man står på den, så att den kan tas bort', () => {
    const target = describeSelectionTarget(placed, { openInstanceId: 'S2' });
    expect(target?.kind === 'section' ? target.isRemovable : undefined).toBe(true);
    expect(target?.entry.instance.id).toBe('S2');
    // Väggen på huset som sektionen lades till på hör till förra valet.
    const afterAdding = describeSelectionTarget(placed, { openInstanceId: 'S2', selectedSocket: { instanceId: 'S1', socketId: 'side-right' } });
    expect(afterAdding?.kind).toBe('section');
  });

  it('ger sektionen som står på fatet utan Ta bort, eftersom den inte går att ta bort', () => {
    const target = describeSelectionTarget(placed, { openInstanceId: 'S1' });
    expect(target?.kind === 'section' ? target.isRemovable : undefined).toBe(false);
  });
});
