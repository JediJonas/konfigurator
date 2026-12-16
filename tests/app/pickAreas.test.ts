import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { listPickAreas, triangulatePlanarRegion } from '../../src/app/three/pickAreas';
import { findLeafInstanceOf } from '../../src/app/ui/socketSelection';
import { designWithExtensions } from '../domains/extensionFixtures';
import { doorOn, windowOn } from '../domains/openingFixtures';

describe('tryck på fönster och dörrar i 3D-vyn', () => {
  const design = designWithExtensions(windowOn('side-right', { mullions: 'four', hasShutters: true }), doorOn('gable-front'));
  const placed = placeInstances(design, gingerbreadDomain);

  it('ger fönstrets rutor och spröjs och dörrens öppning en yta att trycka på, men inte sektionerna', () => {
    const areas = listPickAreas(placed);
    // Fyra rutor och spröjsen i kors.
    expect(areas.map((area) => area.instanceId)).toEqual(['F1', 'F1', 'F1', 'F1', 'F1', 'D1']);
  });

  it('ger dörren med fönster runtom en yta att trycka på där dörren är vägg, utanför väggen', () => {
    const framed = placeInstances(designWithExtensions(doorOn('gable-front', { kind: 'withLights' })), gingerbreadDomain);
    const areas = listPickAreas(framed);
    // Fönstret runt dörren och dörren själv.
    expect(areas.map((area) => area.instanceId)).toEqual(['D1', 'D1']);
    const [hole, door] = areas;
    const wallSide = (area: typeof hole) => (area?.region ?? []).map((point) => point.z);
    expect(Math.max(...wallSide(door))).toBeGreaterThan(Math.max(...wallSide(hole)));
  });

  it('delar en yta i trianglar även när den står lodrätt', () => {
    const [area] = listPickAreas(placed);
    if (!area) throw new Error('Ingen yta');
    expect(triangulatePlanarRegion(area.region)).toHaveLength(6);
  });

  it('öppnar fönstret när man trycker på en lucka, men inte när man trycker på väggen', () => {
    const parts = buildParts(design, gingerbreadDomain);
    expect(findLeafInstanceOf(placed, parts, 'F1/shutter-left')).toBe('F1');
    expect(findLeafInstanceOf(placed, parts, 'S1/side-right')).toBeUndefined();
  });
});
