import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import type { Design, Instance } from '../../src/core/model/design';
import type { Part } from '../../src/core/model/part';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { stepParam } from '../../src/core/rules/stepInstance';
import { findInstance } from '../../src/core/model/instanceTree';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { dormerOn } from './dormerFixtures';
import { designWithExtensions, HOST_PARAMS } from './extensionFixtures';
import { houseWith, partById, THICKNESS, worldCorners } from './roofFixtures';

const keyAsLabel = (key: string) => key;
const FLUSH = { eaveDistance: 0 };
/** En kupa som rymmer ett fönster med hel vägg runt sig. */
const WITH_WINDOW = { ...FLUSH, width: 50, wallHeight: 25 };

function errorKeys(design: Design, instanceId = 'K1'): string[] {
  return evaluateDesign(design, gingerbreadDomain, keyAsLabel)
    .violations.filter((violation) => violation.level === 'error' && violation.instanceId === instanceId)
    .map((violation) => violation.message);
}

function windowIn(dormerId: string): Instance {
  return {
    id: `${dormerId}:F1`,
    type: 'gb.window',
    params: { width: 15, height: 15, sillHeight: 10 },
    attachment: { socketId: 'gable-front', u: 0, v: 0, rotationDegrees: 0 },
    children: [],
  };
}

function houseWithDormer(params: Record<string, unknown>, sectionParams: Record<string, unknown>, socketId = 'roof-right'): Design {
  const design = houseWith(sectionParams);
  const section = design.root.children[0];
  if (section) section.children = [dormerOn(socketId, params)];
  return design;
}

/** Den yttersta punkten på delen åt +x i världen (husets högra långsida). */
function outermostX(part: Part): number {
  return Math.max(...worldCorners(part).map((corner) => corner.x), ...worldCorners(part, true).map((corner) => corner.x));
}

describe('takkupa i liv med väggen', () => {
  it('vet var takfallets ovansida ligger rakt ovanför väggens utsida: takutsprånget längs lutningen', () => {
    const house = placeInstances(designWithExtensions(), gingerbreadDomain).find((entry) => entry.instance.id === 'S1');
    const socket = house?.sockets.find((candidate) => candidate.id === 'roof-right');
    expect(socket?.supportEdgeV).toBeCloseTo(HOST_PARAMS.eaveOverhang);
  });

  it('står med framväggens utsida i väggens plan när avståndet från takfoten är 0, så att sidoväggarna slutar en tjocklek innanför', () => {
    const design = designWithExtensions({ ...dormerOn('roof-right', WITH_WINDOW), children: [windowIn('K1')] });
    const parts = buildParts(design, gingerbreadDomain);
    const wall = partById(parts, 'S1/side-right');
    const side = partById(parts, 'K1/side-right');
    expect(outermostX(side)).toBeCloseTo(outermostX(wall) - THICKNESS);
  });

  it('slår ihop framväggen med väggen under till en bit, med fönstret i', () => {
    const design = designWithExtensions({ ...dormerOn('roof-right', WITH_WINDOW), children: [windowIn('K1')] });
    const parts = buildParts(design, gingerbreadDomain);
    expect(parts.find((part) => part.id === 'K1/gable-front')).toBeUndefined();
    const wall = partById(parts, 'S1/side-right');
    expect(wall.mergedPartIds).toEqual(['K1/gable-front']);
    expect(boundsOf(wall.outline).maxY).toBeGreaterThan(HOST_PARAMS.wallHeight + 20);
    expect(wall.holes).toHaveLength(1);
    expect(errorKeys(design)).toEqual([]);
    expect(errorKeys(design, 'K1:F1')).toEqual([]);
  });

  it('tar bort husets tak framför och under kupan ända ut till takfoten', () => {
    const parts = buildParts(designWithExtensions(dormerOn('roof-right', FLUSH)), gingerbreadDomain);
    const roof = partById(parts, 'S1/roof-right');
    // Takfotens kant är nu bruten där kupan står: konturen har ett urtag från nederkanten.
    const atEave = roof.outline.filter((point) => Math.abs(point.y) < 1e-6);
    expect(atEave.length).toBeGreaterThan(2);
    const notch = roof.outline.filter((point) => point.y > 1e-6 && point.y < 20);
    expect(notch.length).toBeGreaterThanOrEqual(2);
  });

  it('lämnar framväggen och takfoten som förut när kupan står en bit upp på takfallet', () => {
    const parts = buildParts(designWithExtensions(dormerOn('roof-right')), gingerbreadDomain);
    expect(partById(parts, 'K1/gable-front').mergedPartIds).toBeUndefined();
    expect(partById(parts, 'S1/side-right').mergedPartIds).toBeUndefined();
  });

  it('går med pulpettak och på valmat tak', () => {
    expect(errorKeys(designWithExtensions(dormerOn('roof-right', { ...FLUSH, roof: 'shed', roofPitch: 15 })))).toEqual([]);
    const hip = houseWithDormer(FLUSH, { ...HOST_PARAMS, roof: 'hip' });
    expect(errorKeys(hip)).toEqual([]);
    expect(partById(buildParts(hip, gingerbreadDomain), 'S1/side-right').mergedPartIds).toEqual(['K1/gable-front']);
  });

  it('måste stå på väggen och inte förbi dess ände, även där takutsprånget vid gaveln rymmer den', () => {
    const atU = (u: number) => {
      const design = houseWithDormer(FLUSH, { ...HOST_PARAMS, gableOverhang: 40 });
      const dormer = design.root.children[0]?.children[0];
      if (dormer?.attachment) dormer.attachment.u = u;
      return design;
    };
    expect(errorKeys(atU(60))).toEqual([]);
    expect(errorKeys(atU(70))).toContain('rule.dormerOnRoof');
  });

  it('kan inte stå i liv med en vägg på mansardtakets övre takfall, som inte har någon vägg under sig', () => {
    const mansard = houseWithDormer(FLUSH, { ...HOST_PARAMS, roof: 'mansard' }, 'roof-upper-right');
    expect(errorKeys(mansard)).toContain('rule.dormerOnRoof');
  });

  it('flyttas ut till väggen när avståndet minskas förbi kanten av helt tak', () => {
    let design: Design | undefined = designWithExtensions(dormerOn('roof-right', { eaveDistance: 30 }));
    const distances: unknown[] = [];
    for (let count = 0; count < 6 && design && distances.at(-1) !== 0; count++) {
      design = stepParam(design, gingerbreadDomain, { instanceId: 'K1', key: 'eaveDistance', direction: -1 });
      if (design) distances.push(findInstance(design.root, 'K1')?.params.eaveDistance);
    }
    expect(distances).toEqual([25, 20, 15, 10, 5, 0]);
  });
});
