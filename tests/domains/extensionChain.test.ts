import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/core/model/design';
import { addChildInstance } from '../../src/core/model/instanceTree';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { proposeChild } from '../../src/core/rules/placement';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { SECTION_TYPE_ID } from '../../src/domains/gingerbread/objects/section';
import { designWithExtensions, extension, EXTENSION_PARAMS, HOST_PARAMS } from './extensionFixtures';

/** Bygger på framgaveln gång på gång, som i panelen, och ger förslagens mått. */
function buildOnGables(times: number): { width: unknown; wallHeight: unknown; violations: number }[] {
  let design: Design = designWithExtensions();
  let parentId = 'S1';
  const sizes = [];
  for (let step = 0; step < times; step++) {
    const proposal = proposeChild(design, gingerbreadDomain, { parentId, socketId: 'gable-front', objectTypeId: SECTION_TYPE_ID });
    sizes.push({ width: proposal.instance.params.width, wallHeight: proposal.instance.params.wallHeight, violations: proposal.violations.length });
    if (proposal.violations.length > 0) break;
    design = { ...design, root: addChildInstance(design.root, parentId, proposal.instance) };
    parentId = proposal.instance.id;
  }
  return sizes;
}

describe('tillbyggnader på varandras gavlar', () => {
  it('blir smalare och lägre för varje steg tills den minsta storleken inte ryms, och står sedan bredvid', () => {
    // Huvudhuset är 140 mm brett med 100 mm vägghöjd. När 60 % av gaveln är smalare än 60 mm blir det den minsta bredden,
    // och vägghöjden blir 75 % av förra, nedåt till 5 mm, tills den är lägre än den minsta. Då står nästa sektion bredvid
    // den sista tillbyggnaden som ett torn, och på tornets gavel blir det åter en tillbyggnad.
    expect(buildOnGables(5)).toEqual([
      { width: 80, wallHeight: 75, violations: 0 },
      { width: 60, wallHeight: 55, violations: 0 },
      { width: 60, wallHeight: 40, violations: 0 },
      { width: 60, wallHeight: 60, violations: 0 },
      { width: 60, wallHeight: 45, violations: 0 },
    ]);
  });

  it('får vara lika bred som gaveln men inte bredare', () => {
    const fitsOnGable = (params: Record<string, unknown>) =>
      evaluateDesign(designWithExtensions(extension('gable-front', params)), gingerbreadDomain, (key) => key).violations.every(
        (violation) => violation.level !== 'error',
      );
    expect(fitsOnGable({ ...EXTENSION_PARAMS, width: 120 })).toBe(true);
    expect(fitsOnGable({ ...EXTENSION_PARAMS, width: 140 })).toBe(true);
    expect(fitsOnGable({ ...EXTENSION_PARAMS, width: 145 })).toBe(false);
  });

  it('går från hörn till hörn på långväggen och låter väggarna nå väggens överkant och taket husets nock', () => {
    const host = placeInstances(designWithExtensions(), gingerbreadDomain).find((entry) => entry.instance.id === 'S1');
    const socket = host?.sockets.find((candidate) => candidate.id === 'side-right');
    const { depth, wallHeight, width, roofPitch } = HOST_PARAMS;
    const pitch = (roofPitch * Math.PI) / 180;
    // Takhalvornas övre hörn på ovansidan: nockens undersida plus tjockleken utåt.
    const ridgeTop = wallHeight + (width / 2) * Math.tan(pitch) + 4 * Math.cos(pitch);
    expect(Math.max(...(socket?.bounds ?? []).map((point) => point.x))).toBeCloseTo(depth / 2);
    expect(Math.max(...(socket?.bounds ?? []).map((point) => point.y))).toBeCloseTo(wallHeight);
    expect(Math.max(...(socket?.topBounds ?? []).map((point) => point.y))).toBeCloseTo(ridgeTop);
  });

  it('får den minsta bredden när 60 % av väggen är för smalt', () => {
    const design = designWithExtensions();
    const host = design.root.children[0];
    if (!host) throw new Error('Mallen saknar sektion');
    host.params = { ...HOST_PARAMS, width: 90 };
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: SECTION_TYPE_ID });
    expect(proposal.instance.params).toMatchObject({ width: 60 });
  });

  it('får väggar som går upp över husets vägg men inte över husets nock (ägarens önskan)', () => {
    const errorsWith = (wallHeight: number) =>
      evaluateDesign(designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, wallHeight })), gingerbreadDomain, (key) => key)
        .violations.filter((violation) => violation.level === 'error')
        .map((violation) => violation.message);
    const ridge = HOST_PARAMS.wallHeight + HOST_PARAMS.width / 2;
    expect(errorsWith(HOST_PARAMS.wallHeight)).toEqual([]);
    expect(errorsWith(HOST_PARAMS.wallHeight + 5)).not.toContain('rule.extensionFitsWall');
    expect(errorsWith(ridge + 5)).toContain('rule.extensionFitsWall');
  });

  it('får inte gå med nocken över husets nock', () => {
    const fitsWith = (width: number) =>
      evaluateDesign(
        designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, width, wallHeight: HOST_PARAMS.wallHeight })),
        gingerbreadDomain,
        (key) => key,
      ).violations.every((violation) => violation.level !== 'error');
    // Samma lutning och bredd som huset ger nockar på samma höjd (korstak).
    expect(fitsWith(HOST_PARAMS.width)).toBe(true);
    expect(fitsWith(HOST_PARAMS.width + 10)).toBe(false);
  });

  it('ärver förälderns tak med 75 % av lutningen', () => {
    const design = designWithExtensions();
    const host = design.root.children[0];
    if (!host) throw new Error('Mallen saknar sektion');
    host.params = { ...HOST_PARAMS, roofPitch: 35, eaveOverhang: 12, gableOverhang: 6 };
    const proposal = proposeChild(design, gingerbreadDomain, { parentId: 'S1', socketId: 'gable-front', objectTypeId: SECTION_TYPE_ID });
    expect(proposal.violations).toEqual([]);
    expect(proposal.instance.params).toMatchObject({ roofPitch: 25, eaveOverhang: 12, gableOverhang: 6 });
  });
});
