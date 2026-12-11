import { useEffect, useRef } from 'react';
import { useCameraView } from '../state/cameraView';
import { useDesignStore } from '../state/designStore';
import { useSeenHints } from '../state/seenHints';
import { chooseArrowKeyStep, chooseStepAlongU, readArrowKeyAction } from './arrowKeyShortcut';
import { isTextEntry } from './historyShortcut';
import type { SelectionTarget } from './selectionTarget';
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
 */
export function useArrowKeySteps(target: SelectionTarget | undefined): void {
  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = readArrowKeyAction(event);
      const current = latest.current;
      if (!action || !current || event.defaultPrevented) return;
      if (usesArrowKeys(event.target) || document.querySelector('dialog[open]')) return;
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

/** Sant i ett textfält, en lista, en meny, flikar och liknande, där pilarna redan gör något. */
function usesArrowKeys(target: EventTarget | null): boolean {
  if (isTextEntry(target)) return true;
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return target.closest(ARROW_WIDGET_SELECTOR) !== null;
}
