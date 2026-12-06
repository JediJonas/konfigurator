import { describe, expect, it, vi } from 'vitest';
import type { Design } from '../../../src/core/model/design';
import * as placement from '../../../src/core/pipeline/placeInstances';
import { addProposedChild } from '../../../src/core/rules/addProposedChild';
import { attachInFittingSockets, listAffectedInstanceIds } from '../../../src/core/rules/socketChoice';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { simpleHousePreset } from '../../../src/domains/gingerbread/presets/simpleHouse';

vi.mock('../../../src/core/pipeline/placeInstances', async (importOriginal) => {
  const actual = await importOriginal<typeof placement>();
  return { ...actual, placeInstances: vi.fn(actual.placeInstances) };
});

function houseWithWindowsAndExtension(): Design {
  const requests = [
    { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' },
    { parentId: 'S1', socketId: 'side-right', objectTypeId: 'gb.window' },
    { parentId: 'S1', socketId: 'side-left', objectTypeId: 'gb.section' },
  ];
  return requests.reduce((design, request) => addProposedChild(design, gingerbreadDomain, request), simpleHousePreset.create());
}

describe('attachInFittingSockets', () => {
  it('räknar placeringen en gång när inget objekt byter kopplingspunkt', () => {
    // Placeringen räknades förut en gång per objekt, vilket gjorde fältens gränser långsamma i ett större hus.
    const design = houseWithWindowsAndExtension();
    const instanceIds = listAffectedInstanceIds(design, 'S1');
    expect(instanceIds.length).toBe(4);
    const placeInstances = vi.mocked(placement.placeInstances);
    placeInstances.mockClear();
    const result = attachInFittingSockets(design, gingerbreadDomain, instanceIds);
    expect(result).toBe(design);
    const placedDesigns = placeInstances.mock.calls.filter(([placed]) => placed === design);
    // En gång här; regelkontrollen av tillbyggnadens kopplingspunkt räknar sin egen.
    expect(placedDesigns.length).toBeLessThanOrEqual(2);
  });
});
