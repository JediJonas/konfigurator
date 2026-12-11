import { describe, expect, it } from 'vitest';
import { updateInstance } from '../../src/core/model/instanceTree';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

const outlinesOf = (design: Parameters<typeof placeInstances>[0], instanceId: string) =>
  placeInstances(design, gingerbreadDomain)
    .find((entry) => entry.instance.id === instanceId)
    ?.parts.map((part) => part.outline);

describe('placeringen minns det som objekttypen byggde', () => {
  it('bygger inte om ett objekt som inte har ändrats', () => {
    const design = designWithExtensions();
    const first = outlinesOf(design, 'S1');
    expect(outlinesOf(design, 'S1')).toEqual(first);
    outlinesOf(design, 'S1')?.forEach((outline, index) => expect(outline).toBe(first?.[index]));
  });

  it('bygger om objektet som ändrades', () => {
    const design = designWithExtensions(windowOn('side-right'));
    const placed = placeInstances(design, gingerbreadDomain);
    const changed = { ...design, root: updateInstance(design.root, 'S1', (instance) => ({ ...instance, params: { ...instance.params, depth: 190 } })) };
    const after = placeInstances(changed, gingerbreadDomain);
    const partsOf = (entries: typeof placed, instanceId: string) => entries.find((entry) => entry.instance.id === instanceId)?.parts ?? [];
    expect(partsOf(after, 'S1')[0]?.outline).not.toBe(partsOf(placed, 'S1')[0]?.outline);
    expect(partsOf(after, 'S1')).not.toEqual(partsOf(placed, 'S1'));
  });
});
