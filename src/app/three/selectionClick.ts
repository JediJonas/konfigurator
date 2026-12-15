/** Tangenterna som hålls nere vid ett klick. */
export interface ClickModifiers {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/**
 * Sant när klicket lägger till i markeringen eller tar bort ur den i stället
 * för att välja något nytt (ägarens önskan): Ctrl-klick som på pc, Cmd-klick
 * som på Mac, där Ctrl-klick är högerklick, och Shift-klick på båda.
 */
export function isAddingToSelection(event: ClickModifiers): boolean {
  return event.ctrlKey || event.metaKey || event.shiftKey;
}
