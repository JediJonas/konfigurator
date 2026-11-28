import type { Mm, Vec3 } from './vector';
import { length3, subtract3 } from './vector';

/** Svängar mindre än så här är redan jämna, t.ex. bitarna i en båge, och lämnas som de är. */
const MIN_TURN_DEGREES = 25;
/** Så stor del av en sträcka som högst används till rundningen, så att två hörn intill varandra inte äter upp sträckan. */
const MAX_SHARE_OF_LEG = 0.45;
/** Den längre sträckan intill en topp ska vara minst så här många gånger radien, så att små toppar, t.ex. på ett spetsbågefönster, lämnas som de är. */
const MIN_LEG_RADII = 4;
/** Svängar skarpare än så här är hörn, t.ex. runt ett fönster, och inte toppar. */
const MAX_PEAK_TURN_DEGREES = 60;
/** Så här mycket får en sträcka stiga bort från toppen och ändå räknas som vågrät. */
const LEVEL_TOLERANCE_MM = 0.01;
/** Antal bitar en rundning delas i. */
const ROUND_STEPS = 4;

/**
 * Rundar topparna på en linje, t.ex. taknocken sedd från gaveln (ägarens
 * önskan, bara där): en trubbig topp, där ingen sträcka stiger bort från den
 * och minst en går nedåt (y är upp), byts mot en mjuk kurva som börjar `radius` före toppen och slutar `radius`
 * efter den (kortare om sträckan inte räcker). Andra hörn, t.ex. runt
 * fönster och dörrar, lämnas skarpa. Ändarna ligger kvar, och en sluten
 * linje rundas också där den börjar.
 */
export function roundLineCorners(line: readonly Vec3[], radius: Mm): Vec3[] {
  if (line.length < 3 || radius <= 0) return [...line];
  const isClosed = line.length > 3 && isSame(line[0] as Vec3, line[line.length - 1] as Vec3);
  const points = isClosed ? line.slice(0, -1) : [...line];
  const result: Vec3[] = [];
  points.forEach((point, index) => {
    const before = points[index - 1] ?? (isClosed ? points[points.length - 1] : undefined);
    const after = points[index + 1] ?? (isClosed ? points[0] : undefined);
    if (!before || !after) {
      result.push(point);
      return;
    }
    result.push(...roundCorner(before, point, after, radius));
  });
  return isClosed ? [...result, result[0] as Vec3] : result;
}

/** Punkterna som ersätter hörnet `corner`, eller hörnet självt när det inte är en tydlig topp. */
function roundCorner(before: Vec3, corner: Vec3, after: Vec3, radius: Mm): Vec3[] {
  const [toBefore, toAfter] = [subtract3(before, corner), subtract3(after, corner)];
  const [lengthBefore, lengthAfter] = [length3(toBefore), length3(toAfter)];
  if (lengthBefore === 0 || lengthAfter === 0) return [corner];
  const isNotRising = before.y <= corner.y + LEVEL_TOLERANCE_MM && after.y <= corner.y + LEVEL_TOLERANCE_MM;
  const isFalling = before.y < corner.y - LEVEL_TOLERANCE_MM || after.y < corner.y - LEVEL_TOLERANCE_MM;
  if (!isNotRising || !isFalling || Math.max(lengthBefore, lengthAfter) < MIN_LEG_RADII * radius) return [corner];
  const cosine = (toBefore.x * toAfter.x + toBefore.y * toAfter.y + toBefore.z * toAfter.z) / (lengthBefore * lengthAfter);
  const turnDegrees = 180 - (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI;
  if (turnDegrees < MIN_TURN_DEGREES || turnDegrees > MAX_PEAK_TURN_DEGREES) return [corner];
  const reach = Math.min(radius, MAX_SHARE_OF_LEG * Math.min(lengthBefore, lengthAfter));
  const start = moveFrom(corner, toBefore, reach / lengthBefore);
  const end = moveFrom(corner, toAfter, reach / lengthAfter);
  // Andragradskurva med hörnet som styrpunkt: tangent mot båda sträckorna.
  return Array.from({ length: ROUND_STEPS + 1 }, (_, step) => {
    const s = step / ROUND_STEPS;
    const [a, b, c] = [(1 - s) * (1 - s), 2 * s * (1 - s), s * s];
    return { x: a * start.x + b * corner.x + c * end.x, y: a * start.y + b * corner.y + c * end.y, z: a * start.z + b * corner.z + c * end.z };
  });
}

function moveFrom(point: Vec3, direction: Vec3, factor: number): Vec3 {
  return { x: point.x + direction.x * factor, y: point.y + direction.y * factor, z: point.z + direction.z * factor };
}

function isSame(a: Vec3, b: Vec3): boolean {
  return length3(subtract3(a, b)) < 1e-6;
}
