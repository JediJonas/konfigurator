/**
 * Hur många bildpunkter per CSS-pixel 3D-vyn högst ritar medan man vrider eller
 * zoomar. En Retina-skärm har annars fyra gånger så många, och det var de som
 * fick datorn att gå varm när man scrollade i ett stort hus. När vyn står still
 * ritas den skarp igen.
 */
export const MOVING_PIXEL_RATIO = 1;
/** Så länge efter sista rörelsen vyn ritas skarp igen. */
export const SHARP_AGAIN_AFTER_MS = 300;

/** Upplösningen medan vyn rör sig: som skärmens, men högst `MOVING_PIXEL_RATIO`. */
export function movingPixelRatio(sharpRatio: number): number {
  return Math.min(sharpRatio, MOVING_PIXEL_RATIO);
}

/** Dukens storlek i CSS-pixlar och hur många bildpunkter den har per CSS-pixel. */
export interface CanvasBuffer {
  width: number;
  height: number;
  pixelRatio: number;
}

/** Om duken har fått ny storlek eller upplösning, så att den har tömts och måste ritas om. */
export function hasCanvasBufferChanged(previous: CanvasBuffer, next: CanvasBuffer): boolean {
  return previous.width !== next.width || previous.height !== next.height || previous.pixelRatio !== next.pixelRatio;
}
