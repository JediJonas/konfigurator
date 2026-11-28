import type { Polygon } from './polygon';
import { signedArea } from './polygon';
import type { Mm, Vec2 } from './vector';

/** Hörnen flyttas högst så här många gånger avståndet, så att spetsiga hörn inte skjuter iväg. */
const MAX_MITER_RATIO = 3;

/**
 * Polygonen förstorad med avståndet åt alla håll (förminskad när avståndet är negativt): varje kant flyttas ut
 * vinkelrätt, och hörnen hamnar där de flyttade kanterna möts (gering).
 */
export function growPolygon(polygon: Polygon, distance: Mm): Vec2[] {
  const turn = signedArea(polygon) >= 0 ? 1 : -1;
  const count = polygon.length;
  const outwardNormal = (a: Vec2, b: Vec2): Vec2 => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (turn * (b.y - a.y)) / length, y: (turn * -(b.x - a.x)) / length };
  };
  const grown = polygon.map((point, index) => {
    const previous = polygon[(index - 1 + count) % count] ?? point;
    const next = polygon[(index + 1) % count] ?? point;
    const [before, after] = [outwardNormal(previous, point), outwardNormal(point, next)];
    const bisector = { x: before.x + after.x, y: before.y + after.y };
    const bisectorLength = Math.hypot(bisector.x, bisector.y);
    if (bisectorLength < 1e-9) return { x: point.x + before.x * distance, y: point.y + before.y * distance };
    const cosHalf = (bisector.x * before.x + bisector.y * before.y) / bisectorLength;
    const shift = Math.sign(distance) * Math.min(Math.abs(distance) / Math.max(cosHalf, 1e-9), Math.abs(distance) * MAX_MITER_RATIO);
    return { x: point.x + (bisector.x / bisectorLength) * shift, y: point.y + (bisector.y / bisectorLength) * shift };
  });
  return dropReversedEdges(polygon, grown);
}

/**
 * När polygonen krymps vid ett spetsigt hörn kan kanterna närmast hörnet skjutas förbi varandra, så att den flyttade
 * kanten pekar åt motsatt håll mot sin kant. Hörnet före en sådan kant tas bort, så att konturen inte får en tagg.
 */
function dropReversedEdges(original: Polygon, grown: Vec2[]): Vec2[] {
  const items = grown.map((point, index) => ({ point, index }));
  let isChanged = true;
  while (isChanged && items.length > 3) {
    isChanged = false;
    for (let at = 0; at < items.length && items.length > 3; at++) {
      const [current, following] = [items[at], items[(at + 1) % items.length]];
      if (!current || !following) continue;
      const [from, to] = [original[current.index], original[(current.index + 1) % original.length]];
      if (!from || !to) continue;
      const dot = (to.x - from.x) * (following.point.x - current.point.x) + (to.y - from.y) * (following.point.y - current.point.y);
      if (dot >= 0) continue;
      // Det spetsiga hörnet ligger rätt, där de två flyttade kanterna möts; det flackare hörnet intill det tas bort.
      const isCurrentSharper = findTurn(original, current.index) > findTurn(original, following.index);
      items.splice(isCurrentSharper ? (at + 1) % items.length : at, 1);
      isChanged = true;
      break;
    }
  }
  return items.map((item) => item.point);
}

/** Hur mycket konturen svänger i hörnet (radianer), där kanterna går ihop. */
function findTurn(polygon: Polygon, index: number): number {
  const [previous, point, next] = [polygon[(index - 1 + polygon.length) % polygon.length], polygon[index], polygon[(index + 1) % polygon.length]];
  if (!previous || !point || !next) return 0;
  const [first, second] = [Math.atan2(point.y - previous.y, point.x - previous.x), Math.atan2(next.y - point.y, next.x - point.x)];
  const difference = Math.abs(second - first) % (2 * Math.PI);
  return difference > Math.PI ? 2 * Math.PI - difference : difference;
}
