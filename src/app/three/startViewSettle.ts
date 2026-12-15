/** Hur nära två lägen i följd får ligga för att kameran räknas som stilla, i millimeter. */
const STILL_DISTANCE_MM = 0.01;

/**
 * Glidningen räknas som klar när kameran rör sig långsammare än den här andelen av sin
 * högsta fart. Glidningen bromsar in mot slutet och tar 1 s, men den sista biten syns
 * inte; vid 5 % av farten är det cirka 0,6 s in och ungefär 4 % av vägen kvar, som
 * hinner gå medan hälsningen tonas in (ägarens önskan: direkt när zoomen är klar).
 */
const SETTLED_SPEED_SHARE = 0.05;

/** Längsta väntan på att glidningen börjar; står kameran redan rätt rör den sig aldrig. */
export const MAX_SETTLE_WAIT_MS = 1500;

type Position = readonly [number, number, number];

interface Sample {
  position: Position;
  atMs: number;
}

/**
 * Avgör bild för bild när kamerans första glidning in mot huset ser klar ut: kameran har
 * rört sig och har sedan bromsat in till nästan stilla, eller har inte rört sig inom
 * `MAX_SETTLE_WAIT_MS`.
 */
export function createSettleWatcher(startedAtMs: number): (position: Position, nowMs: number) => boolean {
  let previous: Sample | undefined;
  let topSpeed = 0;
  return (position, nowMs) => {
    const last = previous;
    previous = { position, atMs: nowMs };
    if (!last) return false;
    const distance = distanceBetween(last.position, position);
    if (distance < STILL_DISTANCE_MM) return topSpeed > 0 || nowMs - startedAtMs >= MAX_SETTLE_WAIT_MS;
    const speed = distance / Math.max(nowMs - last.atMs, 1);
    topSpeed = Math.max(topSpeed, speed);
    return speed < topSpeed * SETTLED_SPEED_SHARE;
  };
}

function distanceBetween(a: Position, b: Position): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
