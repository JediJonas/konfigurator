import { describe, expect, it } from 'vitest';
import { computeDesignView } from '../../src/app/rules/designView';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';

const keyAsLabel = (key: string) => key;

describe('delar, regler och kristyr räknade vid sidan av', () => {
  it('ger samma delar och regelbrott som när de räknas direkt', () => {
    const design = designWithExtensions();
    const result = computeDesignView({ id: 3, design }, gingerbreadDomain, keyAsLabel);
    const direct = evaluateDesign(design, gingerbreadDomain, keyAsLabel);
    expect(result.requestId).toBe(3);
    expect(result.parts).toEqual(direct.parts);
    expect(result.violations).toEqual(direct.violations);
    expect(result.bead).toBeUndefined();
  });

  it('räknar kristyren bara när den visas', () => {
    const result = computeDesignView({ id: 1, design: designWithExtensions(), edgeBead: gingerbreadDomain.edgeBead }, gingerbreadDomain, keyAsLabel);
    expect(result.bead?.positions.length).toBeGreaterThan(0);
    expect(result.bead?.indices.length).toBeGreaterThan(0);
  });

  it('säger varför en design inte går att räkna, i stället för att kasta', () => {
    const design = designWithExtensions();
    const broken = {
      ...design,
      root: { ...design.root, children: design.root.children.map((child) => ({ ...child, params: { ...child.params, width: 'bred' } })) },
    };
    const result = computeDesignView({ id: 2, design: broken }, gingerbreadDomain, keyAsLabel);
    expect(result.error).toBeDefined();
    expect(result.parts).toEqual([]);
  });
});
