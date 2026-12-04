import { useEffect, useRef } from 'react';
import { useCameraView } from '../state/cameraView';
import { useDesignStore } from '../state/designStore';
import { chooseStepAlongU, readArrowKeyAction } from './arrowKeyShortcut';
import { isTextEntry } from './historyShortcut';
import type { SelectionTarget } from './selectionTarget';

/** Delen av sidan där piltangenterna gäller: 3D-vyn med snabbvalen. */
const VIEW_SELECTOR = '.viewport';

/**
 * Piltangenterna flyttar det markerade objektet i 3D-vyn och ändrar dess
 * storlek med Skift (ägarens önskan och val), i samma steg och med samma
 * regler som fälten i panelen, och går att ångra. De gäller när inget annat
 * har fokus än 3D-vyn, inte i panelen, i ett textfält eller när en dialog är öppen.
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
      if (!action || !current || current.kind === 'socket' || event.defaultPrevented) return;
      if (!isInView(event.target) || isTextEntry(event.target) || document.querySelector('dialog[open]')) return;
      const { entry } = current;
      const { stepAlongSocket, stepParam } = useDesignStore.getState();
      const keys = entry.objectType.keyboardParams ?? {};
      event.preventDefault();
      if (action.kind === 'move-across') {
        if (!entry.socket) return;
        const direction = chooseStepAlongU(entry.socket.frame.u, useCameraView.getState().readCurrentView?.(), action.screenDirection);
        stepAlongSocket(entry.instance.id, direction);
        return;
      }
      const key = action.kind === 'move-up' ? keys.lift : keys[action.dimension];
      if (key) stepParam(entry.instance.id, key, action.direction);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Sant när tangenten trycktes utan fokus någonstans (sidan själv) eller med fokus i 3D-vyn. */
function isInView(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return true;
  return target === document.body || target.closest(VIEW_SELECTOR) !== null;
}

