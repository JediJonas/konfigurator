import { describe, expect, it } from 'vitest';
import { readQuickActionShortcut } from '../../src/app/ui/quickActionShortcut';

const plain = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

describe('tangenterna för snabbvalen', () => {
  it('tar bort med Delete och Backspace utan Ctrl, Cmd eller Alt', () => {
    expect(readQuickActionShortcut({ ...plain, key: 'Delete' })).toBe('remove');
    expect(readQuickActionShortcut({ ...plain, key: 'Backspace' })).toBe('remove');
    expect(readQuickActionShortcut({ ...plain, key: 'Backspace', metaKey: true })).toBeUndefined();
    expect(readQuickActionShortcut({ ...plain, key: 'Delete', altKey: true })).toBeUndefined();
  });

  it('kopierar och klistrar in med Ctrl eller Cmd', () => {
    expect(readQuickActionShortcut({ ...plain, key: 'c', ctrlKey: true })).toBe('copy');
    expect(readQuickActionShortcut({ ...plain, key: 'C', metaKey: true })).toBe('copy');
    expect(readQuickActionShortcut({ ...plain, key: 'v', metaKey: true })).toBe('paste');
    expect(readQuickActionShortcut({ ...plain, key: 'v' })).toBeUndefined();
    expect(readQuickActionShortcut({ ...plain, key: 'v', ctrlKey: true, shiftKey: true })).toBeUndefined();
  });
});
