import type { Mm, Vec2 } from '../../../core/geometry/vector';

/** Kopplingspunktens överkant rakt ovanför `x`. Utanför punkten finns ingen plats. */
export function findTopOfBounds(bounds: readonly Vec2[], x: Mm): Mm {
  let top = Number.NEGATIVE_INFINITY;
  bounds.forEach((start, index) => {
    const end = bounds[(index + 1) % bounds.length] ?? start;
    const [left, right] = start.x <= end.x ? [start, end] : [end, start];
    if (x < left.x || x > right.x) return;
    const y = left.x === right.x ? Math.max(left.y, right.y) : left.y + ((x - left.x) / (right.x - left.x)) * (right.y - left.y);
    top = Math.max(top, y);
  });
  return top;
}
