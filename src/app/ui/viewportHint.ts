import type { HintId } from '../state/seenHints';
import { chooseArrowKeyStep } from './arrowKeyShortcut';
import type { ArrowKeyAction } from './arrowKeyShortcut';
import type { SelectionTarget } from './selectionTarget';

const MOVE_ACTION: ArrowKeyAction = { kind: 'move-across', screenDirection: 1 };
const RESIZE_ACTIONS: readonly ArrowKeyAction[] = [
  { kind: 'resize', dimension: 'width', direction: 1 },
  { kind: 'resize', dimension: 'height', direction: 1 },
];

/** Det som avgör vilka tips som går att följa. */
export interface HintDevice {
  /** Mus eller styrplatta, där det oftast finns ett tangentbord. */
  hasKeyboard: boolean;
  /** Panelen är ett ark som fälls upp med Visa konfiguration, som i mobilen. */
  hasSheet: boolean;
  /** Snabbmenyn har knappar för att lägga till på det valda. */
  canAddToTarget: boolean;
}

/**
 * Tipset nertill i 3D-vyn, ett i taget (ägarens önskan): först att vrida och
 * zooma, sedan att trycka på en vägg eller på taket, även på pekskärm. Med
 * tangentbord visas för det som är markerat att flytta det med piltangenterna
 * när det går, och sist att ändra storleken med Skift + pil; de går före
 * tipset om att trycka, eftersom man kan ha valt något i panelen. Varje tips
 * visas tills man har gjort det en gång. En sektion som bara står öppen i
 * panelen, t.ex. när sidan laddas, är inte markerad i 3D-vyn och ger inget
 * tips om piltangenterna (ägarens önskan). I mobilen, utan tangentbord och med
 * arket nertill, visas i stället att man fäller upp arket med Visa
 * konfiguration för att ändra läget eller storleken (ägarens önskan). När en
 * vägg eller ett takfall är valt och snabbmenyn har knappar för att lägga till
 * visas först att man väljer där vad som ska läggas till (ägarens önskan).
 */
export function chooseViewportHint(seen: Record<HintId, boolean>, target: SelectionTarget | undefined, device: HintDevice): HintId | undefined {
  if (!seen.view) return 'view';
  if (!seen.quickAdd && target?.kind === 'socket' && device.canAddToTarget) return 'quickAdd';
  const changeHint = target && target.kind !== 'section' ? chooseChangeHint(seen, target, device.hasKeyboard, device.hasSheet) : undefined;
  if (changeHint) return changeHint;
  return seen.pick ? undefined : 'pick';
}

function chooseChangeHint(seen: Record<HintId, boolean>, target: SelectionTarget, hasKeyboard: boolean, hasSheet: boolean): HintId | undefined {
  if (hasKeyboard) return chooseArrowKeyHint(seen, target);
  if (hasSheet && !seen.sheet && canChange(target)) return 'sheet';
  return undefined;
}

/** Sant när det markerade går att flytta eller ändra storlek på. */
function canChange(target: SelectionTarget): boolean {
  return [MOVE_ACTION, ...RESIZE_ACTIONS].some((action) => chooseArrowKeyStep(action, target));
}

function chooseArrowKeyHint(seen: Record<HintId, boolean>, target: SelectionTarget): HintId | undefined {
  if (!seen.arrowMove && chooseArrowKeyStep(MOVE_ACTION, target)) return 'arrowMove';
  if (!seen.arrowResize && RESIZE_ACTIONS.some((action) => chooseArrowKeyStep(action, target))) return 'arrowResize';
  return undefined;
}

/** Tipset som ett steg med piltangenterna har visat att man kan. */
export function hintUsedBy(action: ArrowKeyAction): HintId {
  return action.kind === 'resize' ? 'arrowResize' : 'arrowMove';
}
