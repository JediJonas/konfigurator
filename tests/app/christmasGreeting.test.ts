import { describe, expect, it } from 'vitest';
import { isChristmasSeason, rememberGreeting, shouldShowGreeting } from '../../src/app/state/christmasGreeting';
import type { HintStorage } from '../../src/app/state/seenHints';

function createMemoryStorage(): HintStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
}

const blockedStorage: HintStorage = {
  getItem: () => {
    throw new Error('blockerad');
  },
  setItem: () => {
    throw new Error('blockerad');
  },
};

describe('julhälsningen', () => {
  it('visas från 1 till 26 december', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 24, 12, 0))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 26, 23, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 27, 0, 0))).toBe(false);
    expect(isChristmasSeason(new Date(2027, 0, 6))).toBe(false);
  });

  it('visas en gång per jul', () => {
    const storage = createMemoryStorage();
    const christmas = new Date(2026, 11, 6);
    expect(shouldShowGreeting(storage, christmas)).toBe(true);
    rememberGreeting(storage, christmas);
    expect(shouldShowGreeting(storage, new Date(2026, 11, 24))).toBe(false);
    expect(shouldShowGreeting(storage, new Date(2027, 11, 1))).toBe(true);
  });

  it('visas inte utanför julen även om den inte är visad', () => {
    expect(shouldShowGreeting(createMemoryStorage(), new Date(2026, 5, 6))).toBe(false);
  });

  it('visas inte när lagringen är blockerad, så att den inte kommer vid varje laddning', () => {
    expect(shouldShowGreeting(blockedStorage, new Date(2026, 11, 6))).toBe(false);
    expect(() => rememberGreeting(blockedStorage, new Date(2026, 11, 6))).not.toThrow();
  });
});
