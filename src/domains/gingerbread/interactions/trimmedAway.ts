import type { Vec3 } from '../../../core/geometry/vector';
import { dot3, vec3 } from '../../../core/geometry/vector';
import type { Part } from '../../../core/model/part';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';

/** Två ytor räknas som vända från varandra när deras riktningar utåt sett uppifrån bildar mer än 90° med marginal. */
const FACING_AWAY_DOT = 1e-6;

/**
 * Sant för en del av ett annat tak på samma hus som är förlängd in över huset
 * (`Part.isAwaitingTrim`), när objektet (kupa eller skorsten) står på ett takfall som vetter bort från
 * det taket. Det som där sticker upp genom husets tak klipps bort i
 * vinkelrännan, så det kan inte krocka med objektet, t.ex. tillbyggnadens tak
 * eller en kupa på andra sidan nocken.
 */
export function isTrimmedAwayFrom(entry: PlacedInstance, other: PlacedInstance, part: Part): boolean {
  if (!part.isAwaitingTrim || other.parentId !== entry.parentId || !entry.socket || !other.socket) return false;
  return dot3(horizontalOutward(entry.socket.frame.normal), horizontalOutward(other.socket.frame.normal)) < -FACING_AWAY_DOT;
}


/** Vågrätt ut från ytan. */
function horizontalOutward(normal: Vec3): Vec3 {
  const length = Math.hypot(normal.x, normal.z);
  return length > 0 ? vec3(normal.x / length, 0, normal.z / length) : vec3(0, 0, 1);
}
