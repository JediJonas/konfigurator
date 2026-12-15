import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { describeSectionOutline } from '../../src/app/ui/sectionOutline';
import { describeSelectionTarget } from '../../src/app/ui/selectionTarget';
import { measurePixelRect } from '../../src/app/three/outlineRect';
import { designWithExtensions, extension } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';

describe('ramen runt en vald sektion', () => {
  const design = designWithExtensions(windowOn('side-left', { hasShutters: true }), extension('side-right'));
  const placed = placeInstances(design, gingerbreadDomain);
  const parts = buildParts(design, gingerbreadDomain);
  const outlineFor = (openInstanceId: string) => describeSectionOutline(placed, parts, describeSelectionTarget(placed, { openInstanceId }));

  it('går runt sektionens delar och det som sitter på den, men inte runt tillbyggnaden', () => {
    const outline = outlineFor('S1');
    expect([...(outline?.instanceIds ?? [])].sort()).toEqual(['F1', 'S1']);
    expect(outline?.partIds.has('S1/roof-left')).toBe(true);
    expect(outline?.partIds.has('F1/shutter-left')).toBe(true);
    expect([...(outline?.partIds ?? [])].some((id) => id.startsWith('S2'))).toBe(false);
  });

  it('går bara runt tillbyggnaden när den är vald', () => {
    const outline = outlineFor('S2');
    expect([...(outline?.instanceIds ?? [])]).toEqual(['S2']);
    expect(parts.filter((part) => outline?.partIds.has(part.id)).every((part) => part.sourceInstanceId === 'S2')).toBe(true);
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
