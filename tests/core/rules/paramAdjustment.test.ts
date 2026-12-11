import { describe, expect, it } from 'vitest';
import type { Design } from '../../../src/core/model/design';
import { addChildInstance, findInstance } from '../../../src/core/model/instanceTree';
import { listViolations } from '../../../src/core/rules/evaluateDesign';
import { setParamWithinRules } from '../../../src/core/rules/paramAdjustment';
import { proposeChild } from '../../../src/core/rules/placement';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { SECTION_TYPE_ID } from '../../../src/domains/gingerbread/objects/section';
import { dormerParams } from '../../../src/domains/gingerbread/objects/dormer/dormerParams';
import {
  SHED_ROOF_PITCH_DEGREES,
  STANDARD_ROOF_PITCH_DEGREES,
  STANDARD_SPIRE_PITCH_DEGREES,
  sectionParams,
} from '../../../src/domains/gingerbread/objects/sectionParams';
import { simpleHousePreset } from '../../../src/domains/gingerbread/presets/simpleHouse';

/** Ursprungsläget med en föreslagen tillbyggnad (sadeltak 45°) på främre gaveln. */
function startWithFrontExtension(): Design {
  const design = simpleHousePreset.create();
  const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: SECTION_TYPE_ID });
  return { ...design, root: addChildInstance(design.root, 'S1', proposal.instance) };
}

function setExtensionParam(design: Design, key: string, value: unknown): Design {
  return setParamWithinRules(design, gingerbreadDomain, { instanceId: 'S2', key, value });
}

function listErrors(design: Design): string[] {
  return listViolations(design, gingerbreadDomain, (key) => key)
    .filter((violation) => violation.level === 'error')
    .map((violation) => violation.message);
}

function paramsOf(design: Design): Record<string, unknown> {
  return findInstance(design.root, 'S2')?.params ?? {};
}

describe('byte av taktyp med en ärvd lutning', () => {
  it('ger pulpettaket på gaveln 15° när det ryms', () => {
    const design = setExtensionParam(startWithFrontExtension(), 'roof', 'shed');
    expect(paramsOf(design)).toMatchObject({ roof: 'shed', roofPitch: SHED_ROOF_PITCH_DEGREES });
    expect(listErrors(design)).toEqual([]);
  });

  it('sätter inte om lutningen när pulpettaket redan är valt', () => {
    const shed = setExtensionParam(setExtensionParam(startWithFrontExtension(), 'roof', 'shed'), 'roofPitch', 20);
    expect(paramsOf(setExtensionParam(shed, 'roof', 'shed'))).toMatchObject({ roof: 'shed', roofPitch: 20 });
  });

  it('ändrar inte standardvärdet, så att sparade hus och länkar läses som förut', () => {
    expect(sectionParams.parse({ roof: 'shed' }).roofPitch).toBe(45);
    expect(dormerParams.parse({ roof: 'shed' }).roofPitch).toBe(45);
  });

  it('behåller lutningen när den nya taktypen ryms med den', () => {
    // Tillbyggnaden har ärvt 35° från husets 45°; valmat tak och mansardtak sätter 45°, platt tak rör inte lutningen.
    for (const [roof, roofPitch] of [
      ['hip', 45],
      ['mansard', 45],
      ['flat', 35],
    ] as const) {
      const design = setExtensionParam(startWithFrontExtension(), 'roof', roof);
      expect(paramsOf(design)).toMatchObject({ roof, roofPitch });
      expect(listErrors(design)).toEqual([]);
    }
  });

  it('ger varje taktyp sin egen lutning när man byter tillbaka från pulpettak', () => {
    for (const roof of ['gable', 'hip', 'mansard']) {
      const design = setExtensionParam(setExtensionParam(startWithFrontExtension(), 'roof', 'shed'), 'roof', roof);
      expect(paramsOf(design)).toMatchObject({ roof, roofPitch: STANDARD_ROOF_PITCH_DEGREES });
      expect(listErrors(design)).toEqual([]);
    }
  });

  it('sätter taktypens lutning även när en egen lutning var vald för en annan taktyp', () => {
    const steep = setExtensionParam(startWithFrontExtension(), 'roofPitch', 30);
    expect(paramsOf(setExtensionParam(steep, 'roof', 'hip'))).toMatchObject({ roof: 'hip', roofPitch: STANDARD_ROOF_PITCH_DEGREES });
  });

  it('rör inte lutningen när man väljer ett tak utan lutning', () => {
    const shed = setExtensionParam(startWithFrontExtension(), 'roof', 'shed');
    expect(paramsOf(setExtensionParam(shed, 'roof', 'flat'))).toMatchObject({ roof: 'flat', roofPitch: SHED_ROOF_PITCH_DEGREES });
  });

  it('ger tornspiran sin egen lutning när man byter antal sidor', () => {
    const spire = setExtensionParam(setExtensionParam(startWithFrontExtension(), 'roof', 'spire4'), 'spirePitch', 55);
    expect(paramsOf(setExtensionParam(spire, 'roof', 'spire8'))).toMatchObject({ roof: 'spire8', spirePitch: STANDARD_SPIRE_PITCH_DEGREES });
  });

  it('ändrar bara fältet när ett tal ändras', () => {
    const design = setExtensionParam(startWithFrontExtension(), 'roofPitch', 60);
    expect(paramsOf(design)).toMatchObject({ roof: 'gable', roofPitch: 60 });
  });

  it('ställer sektionen bredvid väggen när taktypen bara går på fatet', () => {
    const design = setExtensionParam(startWithFrontExtension(), 'roof', 'spire4');
    expect(paramsOf(design)).toMatchObject({ roof: 'spire4' });
    expect(findInstance(design.root, 'S2')?.attachment?.socketId).toBe('beside-gable-front');
    expect(listErrors(design)).toEqual([]);
  });
});
