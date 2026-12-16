import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { describeSectionOutline } from '../../src/app/ui/sectionOutline';
import { describeSelectionTarget } from '../../src/app/ui/selectionTarget';
import { measurePixelRect } from '../../src/app/three/outlineRect';
import { boundsOf } from '../../src/core/geometry/polygon';
import { designWithExtensions, extension, EXTENSION_PARAMS } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

describe('ramen runt en vald sektion', () => {
  const design = designWithExtensions(windowOn('side-left', { hasShutters: true }), extension('side-right'));
  const placed = placeInstances(design, gingerbreadDomain);
  const parts = buildParts(design, gingerbreadDomain);
  const outlineFor = (openInstanceId: string) => describeSectionOutline(placed, parts, describeSelectionTarget(placed, { openInstanceId }));

  it('går runt sektionens delar och det som sitter på den, men inte runt tillbyggnaden', () => {
    const outline = outlineFor('S1');
    expect([...(outline?.instanceIds ?? [])].sort()).toEqual(['F1', 'S1']);
    expect(outline?.areas.has('S1/roof-left')).toBe(true);
    expect(outline?.areas.has('F1/shutter-left')).toBe(true);
    expect([...(outline?.areas.keys() ?? [])].some((id) => id.startsWith('S2'))).toBe(false);
    // Väggen med fönstret fylls utan hål, så att ramen inte går runt fönsterhålet.
    const wall = parts.find((part) => part.id === 'S1/side-left');
    expect(wall?.holes.length).toBeGreaterThan(0);
    expect(outline?.areas.get('S1/side-left')).toEqual([wall?.outline]);
  });

  it('går bara runt tillbyggnaden när den är vald', () => {
    const outline = outlineFor('S2');
    expect([...(outline?.instanceIds ?? [])]).toEqual(['S2']);
    expect(parts.filter((part) => outline?.areas.has(part.id)).every((part) => part.sourceInstanceId === 'S2')).toBe(true);
  });

  it('finns inte när en vägg eller ett fönster är valt', () => {
    const wall = describeSelectionTarget(placed, { openInstanceId: 'S1', selectedSocket: { instanceId: 'S1', socketId: 'side-left' } });
    expect(describeSectionOutline(placed, parts, wall)).toBeUndefined();
    expect(outlineFor('F1')).toBeUndefined();
  });
});

describe('området där ramen ritas', () => {
  it('täcker punkterna med marginal och stannar vid duken', () => {
    const rect = measurePixelRect(
      [
        { x: -0.5, y: -0.5 },
        { x: 0.5, y: 2 },
      ],
      { width: 200, height: 100 },
      4,
    );
    expect(rect).toEqual({ x: 46, y: 21, width: 108, height: 79 });
  });

  it('ger ingenting när sektionen ligger utanför duken', () => {
    expect(
      measurePixelRect(
        [
          { x: 2, y: 0 },
          { x: 3, y: 0.5 },
        ],
        { width: 200, height: 100 },
        4,
      ),
    ).toBeUndefined();
  });
});

describe('ramen runt en tillbyggnad i liv med husets vägg', () => {
  const flush = { ...EXTENSION_PARAMS, width: 70, wallHeight: 100, isFlush: true };
  const design = designWithExtensions(extension('side-right', flush));
  const placed = placeInstances(design, gingerbreadDomain);
  const parts = buildParts(design, gingerbreadDomain);
  const outlineFor = (openInstanceId: string) => describeSectionOutline(placed, parts, describeSelectionTarget(placed, { openInstanceId }));

  it('räknar gavelspetsen i husets vägg till tillbyggnaden', () => {
    const area = outlineFor('S2')?.areas.get('S1/side-right') ?? [];
    expect(area).toHaveLength(1);
    expect(boundsOf(area[0] ?? []).maxY).toBeCloseTo(135, 0);
  });

  it('räknar husets vägg utan gavelspetsen till huset', () => {
    const area = outlineFor('S1')?.areas.get('S1/side-right') ?? [];
    expect(area.length).toBeGreaterThan(0);
    expect(Math.max(...area.map((polygon) => boundsOf(polygon).maxY))).toBeCloseTo(100, 0);
  });
});
