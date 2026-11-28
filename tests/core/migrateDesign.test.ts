import { describe, expect, it } from 'vitest';
import { DESIGN_SCHEMA_VERSION } from '../../src/core/model/design';
import { migrateDesign } from '../../src/core/model/migrateDesign';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';

describe('migrering av sparade designer', () => {
  it('öppnar en design i dagens format som den är', () => {
    const design = simpleHousePreset.create();
    expect(migrateDesign(JSON.parse(JSON.stringify(design)))).toEqual(design);
  });

  it('ger fönster och dörrar id efter sin sektion i designer från version 1', () => {
    const design = simpleHousePreset.create();
    const window = (id: string) => ({ id, type: 'gb.window', params: {}, attachment: { socketId: 'side-left', u: 0, v: 0, rotationDegrees: 0 }, children: [] });
    const house = design.root.children[0]!;
    const old = { ...design, version: 1, root: { ...design.root, children: [{ ...house, children: [...house.children, window('F2'), window('F1')] }] } };
    const migrated = migrateDesign(JSON.parse(JSON.stringify(old)));
    expect(migrated.version).toBe(DESIGN_SCHEMA_VERSION);
    expect(migrated.root.children[0]!.children.map((child) => child.id).slice(-2)).toEqual([`${house.id}:F2`, `${house.id}:F1`]);
  });

  it('vägrar designer från en nyare version och sådant som inte är designer', () => {
    expect(() => migrateDesign({ ...simpleHousePreset.create(), version: DESIGN_SCHEMA_VERSION + 1 })).toThrow();
    expect(() => migrateDesign({ hello: 'world' })).toThrow();
    expect(() => migrateDesign(null)).toThrow();
  });
});
