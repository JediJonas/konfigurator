import { describe, expect, it } from 'vitest';
import type { Design, Instance } from '../../src/core/model/design';
import { addChildInstance } from '../../src/core/model/instanceTree';
import { proposeChild } from '../../src/core/rules/placement';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { flattenParentRoof } from '../../src/domains/gingerbread/objects/extensionProposal';
import { SECTION_TYPE_ID } from '../../src/domains/gingerbread/objects/section';
import { VERANDA_TYPE_ID } from '../../src/domains/gingerbread/objects/veranda/veranda';
import { designWithExtensions, extension, EXTENSION_PARAMS, HOST_PARAMS } from './extensionFixtures';
import { verandaOn } from './verandaFixtures';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';

/** Huset med eget tak och de här barnen. */
function houseWith(roof: Record<string, unknown>, ...children: Design['root']['children']): Design {
  const design = designWithExtensions(...children);
  const host = design.root.children[0];
  if (!host) throw new Error('Mallen saknar sektion');
  host.params = { ...HOST_PARAMS, ...roof };
  return design;
}

function propose(design: Design, objectTypeId: string, socketId = 'side-right'): Record<string, unknown> {
  const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId, objectTypeId });
  expect(proposal.violations).toEqual([]);
  return proposal.instance.params;
}

describe('tak som ärvs till en ny tillbyggnad eller veranda (ägarens önskan)', () => {
  it('ger en tillbyggnad husets taktyp med 75 % av lutningen', () => {
    expect(propose(houseWith({ roof: 'hip', roofPitch: 45 }), SECTION_TYPE_ID)).toMatchObject({ roof: 'hip', roofPitch: 35 });
  });

  it('ger en tillbyggnad förra tillbyggnadens tak som det är', () => {
    const earlier = extension('side-left', { ...EXTENSION_PARAMS, roof: 'mansard', roofPitch: 40, eaveOverhang: 4 }, 0, 'S1:S2');
    expect(propose(houseWith({ roof: 'gable', roofPitch: 45 }, earlier), SECTION_TYPE_ID)).toMatchObject({ roof: 'mansard', roofPitch: 40, eaveOverhang: 4 });
  });

  it('ger en veranda husets taktyp, utsprång och 75 % av lutningen, som en tillbyggnad', () => {
    const params = propose(houseWith({ roof: 'gable', roofPitch: 45, eaveOverhang: 10, gableOverhang: 10 }), VERANDA_TYPE_ID);
    expect(params).toMatchObject({ roof: 'gable', roofPitch: 35, eaveOverhang: 10, gableOverhang: 10, depth: 50 });
  });

  it('ger en veranda förra verandans tak som det är', () => {
    const earlier = verandaOn('side-left', { roof: 'shed', roofPitch: 20 }, 0, 'S1:V1');
    expect(propose(houseWith({ roof: 'gable', roofPitch: 45 }, earlier), VERANDA_TYPE_ID)).toMatchObject({ roof: 'shed', roofPitch: 20 });
  });

  it('ger en veranda sadeltak när huset har tornspira', () => {
    expect(propose(houseWith({ roof: 'spire4', roofPitch: 45 }), VERANDA_TYPE_ID)).toMatchObject({ roof: 'gable' });
  });

  it('gör aldrig lutningen flackare än fältets minsta', () => {
    expect(flattenParentRoof({ roofPitch: 12 })).toMatchObject({ roofPitch: 10 });
  });

  it('avrundar lutningen till närmaste hela fem grader', () => {
    expect(flattenParentRoof({ roofPitch: 50 })).toMatchObject({ roofPitch: 40 });
    expect(flattenParentRoof({ roofPitch: 35 })).toMatchObject({ roofPitch: 25 });
    expect(flattenParentRoof({ roof: 'flat' })).toEqual({ roof: 'flat' });
  });
});

describe('tak som ärvs från huset i mallen, som bara sparar sina mått', () => {
  it('ger en veranda husets sadeltak med 35°, som en tillbyggnad', () => {
    const design = simpleHousePreset.create();
    const veranda = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: VERANDA_TYPE_ID });
    const section = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', objectTypeId: SECTION_TYPE_ID });
    expect(veranda.instance.params).toMatchObject({ roof: 'gable', roofPitch: 35 });
    expect(section.instance.params).toMatchObject({ roof: 'gable', roofPitch: 35 });
  });
});

describe('sektion bredvid när raden av tillbyggnader har nått botten (ägarens val)', () => {
  it('får farförälderns tak som det är, och tillbyggnaderna innan 75 % av förra', () => {
    let design = houseWith({ roof: 'gable', roofPitch: 60 });
    let parentId = 'S1';
    const added: Instance[] = [];
    for (let step = 0; step < 4; step++) {
      const proposal = proposeChild(design, gingerbreadDomain, { parentId, socketId: 'gable-front', objectTypeId: SECTION_TYPE_ID });
      expect(proposal.violations).toEqual([]);
      added.push(proposal.instance);
      design = { ...design, root: addChildInstance(design.root, parentId, proposal.instance) };
      parentId = proposal.instance.id;
    }
    // 60° blir 45, 35 och 25 på tillbyggnaderna; sektionen bredvid den lägsta får 35° som tillbyggnaden före den.
    expect(added.map((instance) => instance.params.roofPitch)).toEqual([45, 35, 25, 35]);
    expect(added[3]?.attachment?.socketId).toMatch(/^beside-/);
  });
});
