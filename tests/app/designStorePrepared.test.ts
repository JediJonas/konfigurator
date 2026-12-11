import { beforeEach, describe, expect, it } from 'vitest';
import type { Instance } from '../../src/core/model/design';
import { findInstance } from '../../src/core/model/instanceTree';
import { prepareChild } from '../../src/core/rules/addProposedChild';
import { useDesignStore } from '../../src/app/state/designStore';
import { gingerbreadDomain } from '../../src/domains/gingerbread';

const store = useDesignStore;
const request = { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' };

/** Ett fönster med ett annat läge än förslaget, så att testet ser vilket som lades in. */
function preparedWindow(): Instance {
  const { instance } = prepareChild(store.getState().design, gingerbreadDomain, request);
  if (!instance?.attachment) throw new Error('Fönstret ryms inte på mallen.');
  return { ...instance, attachment: { ...instance.attachment, u: instance.attachment.u + 5 } };
}

describe('ett förslag som räknats vid sidan av', () => {
  beforeEach(() => {
    store.getState().replaceDesign(gingerbreadDomain.presets[0]!.create());
  });

  it('läggs in direkt när det räknades för designen som visas', () => {
    const instance = preparedWindow();
    store.getState().addChild(request, { basedOn: store.getState().design, instance });
    expect(findInstance(store.getState().design.root, instance.id)?.attachment?.u).toBe(instance.attachment?.u);
  });

  it('används inte när designen har ändrats sedan dess, utan förslaget räknas igen', () => {
    const instance = preparedWindow();
    const basedOn = store.getState().design;
    store.getState().setThickness(basedOn.material.thickness + 1);
    store.getState().addChild(request, { basedOn, instance });
    const added = findInstance(store.getState().design.root, instance.id);
    expect(added).toBeDefined();
    expect(added?.attachment?.u).not.toBe(instance.attachment?.u);
  });
});
