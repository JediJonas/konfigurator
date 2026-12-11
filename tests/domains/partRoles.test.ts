import { describe, expect, it } from 'vitest';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { ROOF_TYPES } from '../../src/domains/gingerbread/objects/sectionParams';
import { PART_ROLE } from '../../src/domains/gingerbread/partRoles';

/** Sorten som delens id sa förut, när samverkan läste den ur id:t. */
function roleFromId(localId: string): string | undefined {
  if (localId === 'roof-plate') return PART_ROLE.roofPlate;
  if (localId.startsWith('roof') || localId.startsWith('spire-')) return PART_ROLE.roofFace;
  if (localId.startsWith('rim-')) return PART_ROLE.rim;
  return undefined;
}

describe('delarnas sort', () => {
  it.each(ROOF_TYPES)('märker takets delar med sin sort på %s', (roof) => {
    const design = gingerbreadDomain.presets[0]!.create();
    const withRoof = { ...design, root: { ...design.root, children: design.root.children.map((child) => ({ ...child, params: { ...child.params, roof } })) } };
    const parts = placeInstances(withRoof, gingerbreadDomain).flatMap((entry) => entry.parts);
    expect(parts.some((part) => part.role !== undefined)).toBe(true);
    for (const part of parts) expect([part.id, part.role]).toEqual([part.id, roleFromId(part.id.slice(part.id.indexOf('/') + 1))]);
  });
});
