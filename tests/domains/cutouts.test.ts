import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';
import { doorOn, windowOn } from './openingFixtures';
import { houseWithTower } from './neighborFixtures';

const hasCutouts = (parts: ReturnType<typeof buildParts>, id: string) => (parts.find((part) => part.id === id)?.cutouts?.length ?? 0) > 0;

const partsWithHoles = (parts: ReturnType<typeof buildParts>) => parts.filter((part) => part.holes.length > 0).length;

describe('urtag märks på delarna (ägarens önskan)', () => {
  it('märker öppningen i husets vägg där en tillbyggnad sitter, så att kanterna längs den inte får kristyr', () => {
    const parts = buildParts(designWithExtensions(extension('side-right', EXTENSION_PARAMS)), gingerbreadDomain);
    expect(hasCutouts(parts, 'S1/side-right')).toBe(true);
    expect(hasCutouts(parts, 'S1/side-left')).toBe(false);
  });

  it('märker hålet i den lägre väggen där en högre vägg står (gemensam vägg)', () => {
    const parts = buildParts(houseWithTower({ width: 60, depth: 60, wallHeight: 190, roof: 'spire8' }), gingerbreadDomain);
    expect(parts.some((part) => part.id.startsWith('S1/side-right') && hasCutouts(parts, part.id))).toBe(true);
  });

  it('märker inte fönster- och dörröppningar, som ska ha kristyr', () => {
    const parts = buildParts(designWithExtensions(windowOn('side-right'), doorOn('side-left')), gingerbreadDomain);
    expect(partsWithHoles(parts)).toBeGreaterThan(0);
    expect(parts.some((part) => part.cutouts !== undefined)).toBe(false);
  });
});
