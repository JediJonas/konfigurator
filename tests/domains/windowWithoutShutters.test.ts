import { describe, expect, it } from 'vitest';
import type { Instance } from '../../src/core/model/design';
import { proposeChild } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';

function windowAt(id: string, socketId: string, u: number, params: Record<string, unknown>): Instance {
  return {
    id,
    type: 'gb.window',
    params: { height: 80, sillHeight: 5, shape: 'rect', mullions: 'none', ...params },
    attachment: { socketId, u, v: 0, rotationDegrees: 0 },
    children: [],
  };
}

describe('nytt fönster när luckorna inte ryms', () => {
  it('föreslås utan luckor när inget fönster med luckor ryms', () => {
    const design = simpleHousePreset.create();
    const host = design.root.children[0];
    if (!host) throw new Error('Mallen saknar sektion');
    // Två breda fönster på vänster långsida lämnar en lucka i mitten som rymmer ett litet fönster men inte dess luckor.
    host.children = [
      windowAt('F1', 'side-left', 42.5, { width: 60, hasShutters: false }),
      windowAt('F2', 'side-left', -42.5, { width: 60, hasShutters: false }),
      windowAt('F3', 'side-right', 0, { width: 25, hasShutters: true }),
    ];
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: host.id, socketId: 'side-left', objectTypeId: 'gb.window' });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toMatchObject({ hasShutters: false });
  });
});
