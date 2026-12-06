/** Hur nära två lägen i följd får ligga för att kameran räknas som stilla, i millimeter. */
const STILL_DISTANCE_MM = 0.01;

/** Längsta väntan på att glidningen börjar; står kameran redan rätt rör den sig aldrig. */
export const MAX_SETTLE_WAIT_MS = 1500;

type Position = readonly [number, number, number];

/**
 * Avgör bild för bild när kamerans första glidning in mot huset är klar: kameran har
 * rört sig och står sedan still en bild, eller har inte rört sig inom `MAX_SETTLE_WAIT_MS`.
 */
export function createSettleWatcher(startedAtMs: number): (position: Position, nowMs: number) => boolean {
  let previous: Position | undefined;
  let hasMoved = false;
  return (position, nowMs) => {
    const last = previous;
    previous = position;
    if (!last) return false;
    if (distanceBetween(last, position) >= STILL_DISTANCE_MM) {
      hasMoved = true;
      return false;
    }
    return hasMoved || nowMs - startedAtMs >= MAX_SETTLE_WAIT_MS;
  };
}

function distanceBetween(a: Position, b: Position): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
