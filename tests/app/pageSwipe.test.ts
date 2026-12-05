import { describe, expect, it } from 'vitest';
import { MAX_SWIPE_DURATION_MS, MIN_SWIPE_DISTANCE_PX, readPageStep } from '../../src/app/ui/pageSwipe';

describe('readPageStep', () => {
  it('bläddrar till nästa sida när fingret dras åt vänster', () => {
    expect(readPageStep({ deltaX: -120, deltaY: 10, durationMs: 200 })).toBe(1);
  });

  it('bläddrar till föregående sida när fingret dras åt höger', () => {
    expect(readPageStep({ deltaX: 120, deltaY: -10, durationMs: 200 })).toBe(-1);
  });

  it('bläddrar inte vid ett kort drag eller ett tryck', () => {
    expect(readPageStep({ deltaX: MIN_SWIPE_DISTANCE_PX - 1, deltaY: 0, durationMs: 100 })).toBe(0);
    expect(readPageStep({ deltaX: 0, deltaY: 0, durationMs: 100 })).toBe(0);
  });

  it('bläddrar inte när draget mest är lodrätt', () => {
    expect(readPageStep({ deltaX: -80, deltaY: 70, durationMs: 200 })).toBe(0);
  });

  it('bläddrar inte vid ett långsamt drag', () => {
    expect(readPageStep({ deltaX: -200, deltaY: 0, durationMs: MAX_SWIPE_DURATION_MS + 1 })).toBe(0);
  });
});
