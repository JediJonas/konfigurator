/**
 * Rullning i höjdled i modalen med en ritningssida i full bredd (ägarens
 * önskan). Ren logik: tangenten och rutans höjd avgör hur långt sidan rullas.
 */

/** Så långt upp- och nedpilarna rullar, som en webbläsares eget steg. */
export const ARROW_SCROLL_PX = 40;

/** Page Up och Page Down rullar så stor del av rutans höjd, så att en bit av förra vyn syns kvar. */
export const PAGE_SCROLL_SHARE = 0.9;

/**
 * Antal pixlar att rulla nedåt (negativt uppåt) för en tangent, eller
 * `undefined` när tangenten inte rullar. Home och End går till början och
 * slutet.
 */
export function readScrollStep(key: string, viewHeight: number): number | undefined {
  switch (key) {
    case 'ArrowDown':
      return ARROW_SCROLL_PX;
    case 'ArrowUp':
      return -ARROW_SCROLL_PX;
    case 'PageDown':
      return viewHeight * PAGE_SCROLL_SHARE;
    case 'PageUp':
      return -viewHeight * PAGE_SCROLL_SHARE;
    case 'End':
      return Number.POSITIVE_INFINITY;
    case 'Home':
      return Number.NEGATIVE_INFINITY;
    default:
      return undefined;
  }
}
