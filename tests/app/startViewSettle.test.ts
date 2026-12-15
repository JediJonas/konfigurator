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

  it('räknar glidningen som klar när den har bromsat in, före sista biten', () => {
    // Samma inbromsning som 3D-vyns glidning på 1 s, i 60 bilder per sekund.
    const easeGlide = (share: number) => 1 - Math.exp(-5 * share) + 0.007 * share;
    const frameMs = 1000 / 60;
    const isSettled = createSettleWatcher(0);
    let settledAtMs: number | undefined;
    for (let atMs = 0; atMs <= 1000 && settledAtMs === undefined; atMs += frameMs) {
      if (isSettled([0, 0, 900 - 400 * easeGlide(atMs / 1000)], atMs)) settledAtMs = atMs;
    }
    expect(settledAtMs).toBeGreaterThan(500);
    expect(settledAtMs).toBeLessThan(700);
  });
});
