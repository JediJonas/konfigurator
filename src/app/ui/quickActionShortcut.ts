import type { ShortcutKey } from './historyShortcut';

export type QuickActionShortcut = 'remove' | 'copy' | 'paste';

/**
 * Tangenterna för snabbvalen (ägarens önskan): Delete tar bort det markerade
 * efter en bekräftelse (Backspace också, eftersom den heter delete på Mac),
 * Ctrl+C (Cmd+C) kopierar och Ctrl+V (Cmd+V) klistrar in.
 */
export function readQuickActionShortcut(event: ShortcutKey): QuickActionShortcut | undefined {
  if (event.altKey) return undefined;
  const hasCommandKey = event.ctrlKey || event.metaKey;
  if (!hasCommandKey) return event.key === 'Delete' || event.key === 'Backspace' ? 'remove' : undefined;
  if (event.shiftKey) return undefined;
  const key = event.key.toLowerCase();
  if (key === 'c') return 'copy';
  if (key === 'v') return 'paste';
  return undefined;
}
