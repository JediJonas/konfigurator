/**
 * Nyp för att zooma ritningssidan i modalen i mobilen (ägarens önskan). Ren
 * logik: avståndet mellan fingrarna ger zoomen, och rullningen räknas så att
 * punkten mellan fingrarna står kvar under dem.
 */

/** Sidan fyller modalens bredd; mindre än så blir den inte. */
export const MIN_PAGE_ZOOM = 1;

/** Fyra gånger modalens bredd räcker för att läsa de minsta texterna på en sida. */
export const MAX_PAGE_ZOOM = 4;

export function clampPageZoom(zoom: number): number {
  return Math.min(MAX_PAGE_ZOOM, Math.max(MIN_PAGE_ZOOM, zoom));
}

/** Zoomen när fingrarna har gått från `startDistance` till `distance` isär, räknat från zoomen när nypet började. */
export function readPinchZoom(startZoom: number, startDistance: number, distance: number): number {
  if (startDistance <= 0) return clampPageZoom(startZoom);
  return clampPageZoom((startZoom * distance) / startDistance);
}

export interface ScrollAnchor {
  /** Rullningen före zoomen. */
  scrollLeft: number;
  scrollTop: number;
  /** Punkten mellan fingrarna, räknad från rutans övre vänstra hörn. */
  offsetX: number;
  offsetY: number;
  fromZoom: number;
  toZoom: number;
}

/** Rullningen efter zoomen, så att samma punkt på sidan står kvar mellan fingrarna. */
export function keepPointUnderFingers({ scrollLeft, scrollTop, offsetX, offsetY, fromZoom, toZoom }: ScrollAnchor): { left: number; top: number } {
  const scale = toZoom / fromZoom;
  return {
    left: Math.max(0, (scrollLeft + offsetX) * scale - offsetX),
    top: Math.max(0, (scrollTop + offsetY) * scale - offsetY),
  };
}
