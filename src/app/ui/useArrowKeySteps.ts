import { useEffect, useRef } from 'react';
import { useCameraView } from '../state/cameraView';
import { useDesignStore } from '../state/designStore';
import { useSeenHints } from '../state/seenHints';
import type { ArrowKeyAction } from './arrowKeyShortcut';
import { chooseArrowKeyStep, chooseMarkedSteps, chooseStepAlongU, readArrowKeyAction } from './arrowKeyShortcut';
import { isTextEntry } from './historyShortcut';
import type { MarkedTarget, SelectionTarget } from './selectionTarget';
import { hintUsedBy } from './viewportHint';

/** Gränssnitt där piltangenterna redan betyder något: listor, menyer, flikar och reglage. */
const ARROW_WIDGET_SELECTOR =
  'select, input, [role="tablist"], [role="listbox"], [role="menu"], [role="menubar"], [role="radiogroup"], [role="slider"], [role="tree"], [role="grid"]';

/**
 * Piltangenterna flyttar det markerade objektet och ändrar dess storlek med
 * Skift (ägarens önskan och val), i samma steg och med samma regler som fälten
 * i panelen, och går att ångra. På en vald vägg ändrar Skift + pil väggens
 * längd och höjd. De gäller var fokus än står, t.ex. på sektionens rubrik i
 * panelen eller i brödsmulan, utom i textfält, listor, flikar och andra
 * gränssnitt där pilarna redan betyder något, och när en dialog är öppen.
 * Med flera markerade objekt gäller de alla (`chooseMarkedSteps`).
 */
export function useArrowKeySteps(target: SelectionTarget | undefined, marked?: readonly MarkedTarget[]): void {
  const latest = useRef(target);
  const latestMarked = useRef(marked);
  useEffect(() => {
    latest.current = target;
    latestMarked.current = marked;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = readArrowKeyAction(event);
      const current = latest.current;
      if (!action || !current || event.defaultPrevented) return;
      if (usesArrowKeys(event.target) || document.querySelector('dialog[open]')) return;
      if (latestMarked.current) {
        if (stepMarked(action, latestMarked.current)) event.preventDefault();
        return;
      }
      const step = chooseArrowKeyStep(action, current);
      if (!step) return;
      event.preventDefault();
      useSeenHints.getState().markHintSeen(hintUsedBy(action));
      const { stepAlongSocket, stepParam } = useDesignStore.getState();
      const instanceId = current.entry.instance.id;
      if (step.kind === 'param') {
        stepParam(instanceId, step.key, step.direction);
      } else {
        const direction = chooseStepAlongU(step.socketU, useCameraView.getState().readCurrentView?.(), step.screenDirection);
        stepAlongSocket(instanceId, direction);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Tar steget med alla markerade objekt. Sant när pilen gällde något av dem, även om steget inte gick. */
function stepMarked(action: ArrowKeyAction, marked: readonly MarkedTarget[]): boolean {
  const steps = chooseMarkedSteps(action, marked, useCameraView.getState().readCurrentView?.());
  if (!steps) return false;
  useSeenHints.getState().markHintSeen(hintUsedBy(action));
  // Samma nyckel för täta tryck med samma objekt och pil, så att de blir ett steg i historiken.
  const what = action.kind === 'resize' ? `resize:${action.dimension}` : action.kind;
  useDesignStore.getState().stepMarked(steps, `marked:${what}:${marked.map((target) => target.entry.instance.id).join(',')}`);
  return true;
}

/** Sant i ett textfält, en lista, en meny, flikar och liknande, där pilarna redan gör något. */
function usesArrowKeys(target: EventTarget | null): boolean {
  if (isTextEntry(target)) return true;
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return target.closest(ARROW_WIDGET_SELECTOR) !== null;
}
