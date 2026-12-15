import { describe, expect, it } from 'vitest';
import { boundsOf, boundsWidth } from '../../src/core/geometry/polygon';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { MIN_SECTION_DEPTH_MM } from '../../src/domains/gingerbread/objects/sectionParams';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';

const THICKNESS = 4;
const keyAsLabel = (key: string) => key;

describe('kort tillbyggnad', () => {
  it('tillåter djup ner till 10 mm men inte kortare, utom 0', () => {
    expect(MIN_SECTION_DEPTH_MM).toBe(10);
    const errorsAt = (depth: number) =>
      evaluateDesign(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, depth })), gingerbreadDomain, keyAsLabel)
        .violations.filter((violation) => violation.level === 'error')
        .map((violation) => violation.message);
    expect(errorsAt(MIN_SECTION_DEPTH_MM)).toEqual([]);
    expect(errorsAt(MIN_SECTION_DEPTH_MM - 5)).toEqual(['rule.sectionTooShort']);
  });

  for (const socketId of ['side-right', 'gable-front']) {
    for (const roof of ['gable', 'shed', 'hip', 'flat']) {
      it(`går att bygga med ${roof} på ${socketId}`, () => {
        const params = { ...EXTENSION_PARAMS, roof, depth: MIN_SECTION_DEPTH_MM, ...(roof === 'shed' ? { roofPitch: 15 } : {}) };
        const { parts, violations } = evaluateDesign(designWithExtensions(extension(socketId, params)), gingerbreadDomain, keyAsLabel);
        expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
        const sides = parts.filter((part) => part.id === 'S2/side-left' || part.id === 'S2/side-right');
        expect(sides).toHaveLength(2);
        // Långväggarna är minst djupet minus en tjocklek långa.
        for (const side of sides) expect(boundsWidth(boundsOf(side.outline))).toBeGreaterThanOrEqual(MIN_SECTION_DEPTH_MM - THICKNESS - 0.01);
      });
    }
  }
});
