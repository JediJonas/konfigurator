import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../src/core/geometry/polygon';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { describeHighlight } from '../../src/app/ui/selectionHighlight';
import { findPartIdAt } from '../../src/app/ui/selectedArea';
import { findSocketOwnedBy } from '../../src/app/ui/socketSelection';
import { vec2 } from '../../src/core/geometry/vector';
import { designWithExtensions, extension, EXTENSION_PARAMS } from '../domains/extensionFixtures';

/** En frontespis: lika hög vägg som huset, sadeltak och I liv med husets vägg. */
const FLUSH_PARAMS = { ...EXTENSION_PARAMS, width: 70, wallHeight: 100, isFlush: true };

describe('markeringen av en vägg som är hopslagen med en annan', () => {
  const design = designWithExtensions(extension('side-right', FLUSH_PARAMS));
  const placed = placeInstances(design, gingerbreadDomain);
  const parts = buildParts(design, gingerbreadDomain);
  const highlightOf = (instanceId: string, socketId: string) => describeHighlight(placed, parts, { selectedSocket: { instanceId, socketId } });

  it('markerar bara tillbyggnadens gavelspets när dess vägg är vald', () => {
    const highlight = highlightOf('S2', 'gable-front');
    expect([...highlight.partIds]).toEqual(['S1/side-right']);
    const area = highlight.areas.get('S1/side-right');
    expect(area).toHaveLength(1);
    // Gaveln är 70 mm bred och når 35 mm över husets 100 mm höga vägg.
    const bounds = boundsOf(area?.[0] ?? []);
    expect(bounds.maxX - bounds.minX).toBeCloseTo(70, 0);
    expect(bounds.maxY).toBeCloseTo(135, 0);
  });

  it('markerar husets vägg utan gavelspetsen när husets vägg är vald', () => {
    const highlight = highlightOf('S1', 'side-right');
    const area = highlight.areas.get('S1/side-right') ?? [];
    expect(area.length).toBeGreaterThan(0);
    expect(Math.max(...area.map((polygon) => boundsOf(polygon).maxY))).toBeCloseTo(100, 0);
  });

  it('markerar hela väggen när inget är hopslaget med den', () => {
    expect(highlightOf('S1', 'side-left').areas.size).toBe(0);
  });

  it('väljer tillbyggnadens vägg när man trycker på gavelspetsen, och husets vägg annars', () => {
    const wall = parts.find((part) => part.id === 'S1/side-right');
    if (!wall) throw new Error('Husets vägg saknas');
    const spike = boundsOf(wall.mergedRegions?.['S2/gable-front']?.[0] ?? []);
    const center = vec2((spike.minX + spike.maxX) / 2, spike.maxY - 5);
    expect(findPartIdAt(wall, center)).toBe('S2/gable-front');
    expect(findSocketOwnedBy(placed, findPartIdAt(wall, center))).toEqual({ instanceId: 'S2', socketId: 'gable-front' });
    expect(findPartIdAt(wall, vec2(spike.minX - 10, 20))).toBe('S1/side-right');
  });
});
