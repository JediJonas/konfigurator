/**
 * Svep åt vänster eller höger mellan ritningens sidor i mobilen (ägarens
 * önskan). Ren logik: rörelsen från fingrets start till slut avgör om det var
 * ett svep och åt vilket håll sidan ska bläddras.
 */

/** Så långt fingret måste dras i sidled för att det ska räknas som ett svep. */
export const MIN_SWIPE_DISTANCE_PX = 50;

/** Sidledes rörelse måste vara så många gånger större än den lodräta, så att ett lodrätt drag inte bläddrar. */
export const MIN_SWIPE_DIRECTION_RATIO = 1.5;

/** Ett långsamt drag är inget svep. */
export const MAX_SWIPE_DURATION_MS = 800;

export interface SwipeMove {
  deltaX: number;
  deltaY: number;
  durationMs: number;
}

/**
 * Antal sidor att bläddra: +1 (nästa) när fingret drogs åt vänster, −1
 * (föregående) åt höger, och 0 när det inte var ett svep.
 */
export function readPageStep({ deltaX, deltaY, durationMs }: SwipeMove): -1 | 0 | 1 {
  if (durationMs > MAX_SWIPE_DURATION_MS) return 0;
  if (Math.abs(deltaX) < MIN_SWIPE_DISTANCE_PX) return 0;
  if (Math.abs(deltaX) < Math.abs(deltaY) * MIN_SWIPE_DIRECTION_RATIO) return 0;
  return deltaX < 0 ? 1 : -1;
}
