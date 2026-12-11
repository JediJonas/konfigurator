import { describe, expect, it } from 'vitest';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { listCrumbs } from '../../src/app/ui/panelBreadcrumb';
import { designWithExtensions, extension } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

describe('brödsmulan i panelen', () => {
  const design = designWithExtensions(windowOn('side-left'), extension('side-right'));
  const placed = placeInstances(design, gingerbreadDomain);
  const wallPartId = placed.find((entry) => entry.instance.id === 'F1')?.socket?.ownerPartId;

  it('visar bara huset när inget är öppet', () => {
    expect(listCrumbs(placed, undefined, { part: {} })).toEqual([{ kind: 'house' }]);
  });

  it('visar sektionen och väggen som är utfälld i den', () => {
    const crumbs = listCrumbs(placed, 'S1', { instanceId: 'S1', part: { wallPartId } });
    expect(crumbs.map((crumb) => crumb.kind)).toEqual(['house', 'instance', 'place']);
    expect(crumbs[2]).toMatchObject({ instanceId: 'S1', place: { wallPartId } });
  });

  it('visar väggen som fönstret sitter på och fönstret sist', () => {
    const crumbs = listCrumbs(placed, 'F1', { part: {} });
    expect(crumbs).toEqual([
      { kind: 'house' },
      { kind: 'instance', instanceId: 'S1' },
      expect.objectContaining({ kind: 'place', instanceId: 'S1', place: { wallPartId } }),
      { kind: 'instance', instanceId: 'F1' },
    ]);
  });

  it('visar taket när det är utfällt', () => {
    const crumbs = listCrumbs(placed, 'S2', { instanceId: 'S2', part: { groupKey: 'group.roof' } });
    expect(crumbs.at(-1)).toEqual({
      kind: 'place',
      instanceId: 'S2',
      place: { groupKey: 'group.roof' },
      labelKey: 'group.roof',
      sideLabelKey: 'socket.roofFace1',
    });
  });

  it('visar det valda takfallet efter taket', () => {
    const crumbs = listCrumbs(placed, 'S1', { instanceId: 'S1', part: { groupKey: 'group.roof' } }, { instanceId: 'S1', socketId: 'roof-left' });
    expect(crumbs.at(-1)).toMatchObject({ kind: 'place', labelKey: 'group.roof', sideLabelKey: 'socket.roofFace2' });
  });

  it('släpper det som var utfällt i en annan sektion', () => {
    expect(listCrumbs(placed, 'S2', { instanceId: 'S1', part: { wallPartId } })).toEqual([{ kind: 'house' }, { kind: 'instance', instanceId: 'S2' }]);
  });
});
