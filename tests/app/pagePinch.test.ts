import { describe, expect, it } from 'vitest';
import { MAX_PAGE_ZOOM, MIN_PAGE_ZOOM, keepPointUnderFingers, readPinchZoom } from '../../src/app/ui/pagePinch';

describe('readPinchZoom', () => {
  it('zoomar lika mycket som fingrarna går isär', () => {
    expect(readPinchZoom(1, 100, 200)).toBe(2);
    expect(readPinchZoom(2, 100, 150)).toBe(3);
  });

  it('blir aldrig mindre än modalens bredd eller större än högsta zoomen', () => {
    expect(readPinchZoom(1, 200, 100)).toBe(MIN_PAGE_ZOOM);
    expect(readPinchZoom(3, 100, 400)).toBe(MAX_PAGE_ZOOM);
  });

  it('behåller zoomen när fingrarna började på samma punkt', () => {
    expect(readPinchZoom(2, 0, 50)).toBe(2);
  });
});

describe('keepPointUnderFingers', () => {
  it('håller punkten mellan fingrarna kvar när sidan blir större', () => {
    expect(keepPointUnderFingers({ scrollLeft: 0, scrollTop: 0, offsetX: 100, offsetY: 200, fromZoom: 1, toZoom: 2 })).toEqual({ left: 100, top: 200 });
    expect(keepPointUnderFingers({ scrollLeft: 50, scrollTop: 100, offsetX: 100, offsetY: 100, fromZoom: 2, toZoom: 4 })).toEqual({ left: 200, top: 300 });
  });

  it('rullar aldrig förbi början', () => {
    expect(keepPointUnderFingers({ scrollLeft: 10, scrollTop: 0, offsetX: 100, offsetY: 100, fromZoom: 2, toZoom: 1 })).toEqual({ left: 0, top: 0 });
  });
});
