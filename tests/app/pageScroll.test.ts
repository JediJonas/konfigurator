import { describe, expect, it } from 'vitest';
import { ARROW_SCROLL_PX, PAGE_SCROLL_SHARE, readScrollStep } from '../../src/app/ui/pageScroll';

describe('readScrollStep', () => {
  it('rullar ett steg med upp- och nedpilarna', () => {
    expect(readScrollStep('ArrowDown', 600)).toBe(ARROW_SCROLL_PX);
    expect(readScrollStep('ArrowUp', 600)).toBe(-ARROW_SCROLL_PX);
  });

  it('rullar nästan en hel ruta med Page Up och Page Down', () => {
    expect(readScrollStep('PageDown', 600)).toBeCloseTo(600 * PAGE_SCROLL_SHARE);
    expect(readScrollStep('PageUp', 600)).toBeCloseTo(-600 * PAGE_SCROLL_SHARE);
  });

  it('går till början och slutet med Home och End', () => {
    expect(readScrollStep('Home', 600)).toBe(Number.NEGATIVE_INFINITY);
    expect(readScrollStep('End', 600)).toBe(Number.POSITIVE_INFINITY);
  });

  it('rullar inte för andra tangenter, så att vänster och höger stegar mellan sidorna', () => {
    expect(readScrollStep('ArrowLeft', 600)).toBeUndefined();
    expect(readScrollStep('ArrowRight', 600)).toBeUndefined();
  });
});
