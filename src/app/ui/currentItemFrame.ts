import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';
import type { Crumb } from './panelBreadcrumb';

/** Attributet som ger det man står på i panelen en gul ram. */
export const CURRENT_ITEM_ATTRIBUTE = 'data-current';

/**
 * Var i panelen det man står på finns: brödsmulans sista led, t.ex. fönstret,
 * väggen eller taket (ägarens önskan). Huset har ingen ram.
 */
export function selectCurrentItem(crumbs: readonly Crumb[]): string | undefined {
  const last = crumbs.at(-1);
  if (!last || last.kind === 'house') return undefined;
  const instance = `[data-instance-id="${quoteValue(last.instanceId)}"]`;
  if (last.kind === 'instance') return instance;
  const groupKey = last.place.wallPartId ?? last.place.groupKey;
  return groupKey ? `${instance} [data-group-key="${quoteValue(groupKey)}"]` : instance;
}

/** Ett värde inom citattecken i en väljare. */
function quoteValue(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

/** Sätter ramen på det man står på, efter varje ritning, eftersom React kan ha bytt ut elementet. */
export function useCurrentItemFrame(container: RefObject<HTMLElement | null>, selector: string | undefined) {
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const current = selector ? root.querySelector(selector) : null;
    for (const element of root.querySelectorAll(`[${CURRENT_ITEM_ATTRIBUTE}]`)) {
      if (element !== current) element.removeAttribute(CURRENT_ITEM_ATTRIBUTE);
    }
    current?.setAttribute(CURRENT_ITEM_ATTRIBUTE, 'true');
  });
}
