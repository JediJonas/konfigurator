import { describe, expect, it } from 'vitest';
import { evaluateDesign } from '../../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { sectionParams } from '../../../src/domains/gingerbread/objects/sectionParams';
import { simpleHousePreset } from '../../../src/domains/gingerbread/presets/simpleHouse';

describe('mallens hus', () => {
  it('bygger utan fel och varje bit ryms på plåten', () => {
    const { parts, violations } = evaluateDesign(simpleHousePreset.create(), gingerbreadDomain, (key) => key);
    expect(parts.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });

  it('har långsidan 20 cm och står i mallen, inte i schemats standardmått som sparade hus och länkar räknar med', () => {
    const params = simpleHousePreset.create().root.children[0]?.params;
    const defaults = sectionParams.parse({});
    expect(params).toEqual({ width: 165, depth: 200, wallHeight: 95 });
    expect(defaults).toMatchObject({ width: 140, depth: 180, wallHeight: 100 });
  });
});
