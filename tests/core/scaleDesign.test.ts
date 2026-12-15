import { MIN_WINDOW_WIDTH_MM } from '../../src/domains/gingerbread/objects/openings/openingProposal';
import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/core/model/design';
import { findLargestScale, scaleDesign } from '../../src/core/model/scaleDesign';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';
import { doorOn, windowOn } from '../domains/openingFixtures';

const { objectTypes } = gingerbreadDomain;

/** Mallens hus med två fönster och en dörr på långsidan. */
function createHouseWithOpenings(): Design {
  const design = simpleHousePreset.create();
  const section = design.root.children[0]!;
  section.children = [windowOn('side-right', {}, -50, 'S1:F1'), windowOn('side-right', {}, 50, 'S1:F2'), doorOn('side-left', {}, 0, 'S1:D1')];
  return design;
}

function findParams(design: Design, id: string): Record<string, unknown> {
  const visit = (instance: Design['root']): Design['root'] | undefined => (instance.id === id ? instance : instance.children.map(visit).find(Boolean));
  return visit(design.root)!.params;
}

describe('scaleDesign', () => {
  it('gör alla längder 10 % större och avrundar till fältens steg', () => {
    const scaled = scaleDesign(createHouseWithOpenings(), objectTypes, 1.1);
    expect(findParams(scaled, 'S1')).toMatchObject({ width: 180, depth: 220, wallHeight: 105, eaveOverhang: 11, gableOverhang: 11 });
    expect(findParams(scaled, 'S1:F1')).toMatchObject({ width: 35, height: 45, sillHeight: 35 });
    expect(findParams(scaled, 'S1:D1')).toMatchObject({ width: 40, height: 65 });
  });

  it('flyttar objekten lika mycket längs väggen, till snäppsteget', () => {
    const scaled = scaleDesign(createHouseWithOpenings(), objectTypes, 0.9);
    const windows = scaled.root.children[0]!.children.filter((child) => child.type === 'gb.window');
    expect(windows.map((window) => window.attachment?.u)).toEqual([-45, 45]);
  });

  it('ändrar inte vinklar, val, antal eller tjockleken', () => {
    const design = createHouseWithOpenings();
    design.root.children[0]!.params.roofPitch = 35;
    design.root.children[0]!.children[2]!.params.stairSteps = 2;
    const scaled = scaleDesign(design, objectTypes, 1.5);
    expect(findParams(scaled, 'S1').roofPitch).toBe(35);
    expect(findParams(scaled, 'S1:F1').shape).toBe('rect');
    expect(findParams(scaled, 'S1:D1').stairSteps).toBe(2);
    expect(scaled.material.thickness).toBe(design.material.thickness);
  });

  it('skriver inte in dolda fält, t.ex. mansardtakets brytlinje i ett sadeltak', () => {
    const scaled = scaleDesign(simpleHousePreset.create(), objectTypes, 1.2);
    expect(findParams(scaled, 'S1')).not.toHaveProperty('mansardBreakHeight');
    expect(findParams(scaled, 'S1')).not.toHaveProperty('rimHeight');
  });

  it('låter ett mått stanna vid sitt minsta värde när huset blir mindre', () => {
    const design = createHouseWithOpenings();
    design.root.children[0]!.children[0]!.params.width = MIN_WINDOW_WIDTH_MM;
    const scaled = scaleDesign(design, objectTypes, 0.8);
    expect(findParams(scaled, 'S1:F1').width).toBe(MIN_WINDOW_WIDTH_MM);
  });

  it('ger ett hus som går att bygga, både större och mindre', () => {
    for (const factor of [0.8, 0.9, 1.1, 1.25]) {
      const { violations } = evaluateDesign(scaleDesign(createHouseWithOpenings(), objectTypes, factor), gingerbreadDomain, (key) => key);
      expect(violations, `faktor ${factor}`).toEqual([]);
    }
  });
});

describe('findLargestScale', () => {
  it('stannar där det största måttet når sitt fälts största värde', () => {
    const design = simpleHousePreset.create();
    design.root.children[0]!.params.wallHeight = 200;
    expect(findLargestScale(design, objectTypes)).toBe(2);
  });
});
