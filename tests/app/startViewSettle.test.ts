import { describe, expect, it } from 'vitest';
import { createSettleWatcher, MAX_SETTLE_WAIT_MS } from '../../src/app/three/startViewSettle';

describe('createSettleWatcher', () => {
  it('väntar tills kameran har glidit in och står still', () => {
    const isSettled = createSettleWatcher(0);
    expect(isSettled([0, 0, 900], 0)).toBe(false);
    expect(isSettled([0, 0, 900], 16)).toBe(false);
    expect(isSettled([0, 0, 700], 32)).toBe(false);
    expect(isSettled([0, 0, 500], 48)).toBe(false);
    expect(isSettled([0, 0, 500], 64)).toBe(true);
  });

  it('räknar kameran som stilla när den inte rör sig alls inom väntetiden', () => {
    const isSettled = createSettleWatcher(0);
    expect(isSettled([0, 0, 500], 0)).toBe(false);
    expect(isSettled([0, 0, 500], MAX_SETTLE_WAIT_MS - 1)).toBe(false);
    expect(isSettled([0, 0, 500], MAX_SETTLE_WAIT_MS)).toBe(true);
  });
});
