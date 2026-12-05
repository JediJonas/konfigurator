import type { HintId } from '../state/seenHints';
import { chooseArrowKeyStep } from './arrowKeyShortcut';
import type { ArrowKeyAction } from './arrowKeyShortcut';
import type { SelectionTarget } from './selectionTarget';

const MOVE_ACTION: ArrowKeyAction = { kind: 'move-across', screenDirection: 1 };
const RESIZE_ACTIONS: readonly ArrowKeyAction[] = [
  { kind: 'resize', dimension: 'width', direction: 1 },
  { kind: 'resize', dimension: 'height', direction: 1 },
];

/**
 * Tipset nertill i 3D-vyn, ett i taget (ägarens önskan): först att vrida och
 * zooma, sedan, med tangentbord, att flytta det markerade med piltangenterna
 * när det går att flytta, och sist att ändra storleken med Skift + pil när det
 * går. Varje tips visas tills man har gjort det en gång.
 */
export function chooseViewportHint(seen: Record<HintId, boolean>, target: SelectionTarget | undefined, hasKeyboard: boolean): HintId | undefined {
  if (!seen.view) return 'view';
  if (!target || !hasKeyboard) return undefined;
  if (!seen.arrowMove && chooseArrowKeyStep(MOVE_ACTION, target)) return 'arrowMove';
  if (!seen.arrowResize && RESIZE_ACTIONS.some((action) => chooseArrowKeyStep(action, target))) return 'arrowResize';
  return undefined;
}

/** Tipset som ett steg med piltangenterna har visat att man kan. */
export function hintUsedBy(action: ArrowKeyAction): HintId {
  return action.kind === 'resize' ? 'arrowResize' : 'arrowMove';
}
