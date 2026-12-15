import { describe, expect, it } from 'vitest';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { MIN_WINDOW_WIDTH_MM } from '../../src/domains/gingerbread/objects/openings/openingProposal';
import { windowParams } from '../../src/domains/gingerbread/objects/openings/window';
import { designWithExtensions } from './extensionFixtures';
import { windowOn } from './openingFixtures';

describe('smalt fönster', () => {
  it('tillåter bredd ner till 10 mm men inte smalare', () => {
    expect(MIN_WINDOW_WIDTH_MM).toBe(10);
    expect(windowParams.shape.width.safeParse(MIN_WINDOW_WIDTH_MM).success).toBe(true);
    expect(windowParams.shape.width.safeParse(MIN_WINDOW_WIDTH_MM - 5).success).toBe(false);
  });

  for (const shape of ['rect', 'arch', 'circle', 'halfMoon', 'pointed', 'slanted', 'triangle']) {
    it(`går att bygga 10 mm brett med formen ${shape}`, () => {
      const design = designWithExtensions(windowOn('side-right', { width: MIN_WINDOW_WIDTH_MM, shape }));
      const { parts, violations } = evaluateDesign(design, gingerbreadDomain, (key) => key);
      expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
      const wall = parts.find((part) => part.id === 'S1/side-right');
      expect(wall?.holes.length).toBeGreaterThan(0);
    });
  }
});
