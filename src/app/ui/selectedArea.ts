import { isPointInPolygon } from '../../core/geometry/hull';
import type { Polygon } from '../../core/geometry/polygon';
import type { Vec2 } from '../../core/geometry/vector';
import { findMergedRegions, subtractMergedRegions } from '../../core/model/mergedRegions';
import type { Part } from '../../core/model/part';
import { PART_PIECE_SEPARATOR } from '../../core/model/part';

/**
 * Den del av en hopslagen del som hör till väggen `partId`, i delens eget
 * plan, så att 3D-vyn bara markerar den. Saknas när hela delen ska markeras:
 * delen är inte hopslagen, eller den ihopslagna delen har inget område.
 *
 * Väljs delen själv markeras allt utom det som slogs ihop med den, t.ex.
 * husets vägg utan gavelspetsen från en tillbyggnad i liv med väggen.
 */
export function findSelectedArea(part: Part, partId: string): Polygon[] | undefined {
  if (!part.mergedRegions || Object.keys(part.mergedRegions).length === 0) return undefined;
  const isOwn = part.id === partId || part.id.startsWith(`${partId}${PART_PIECE_SEPARATOR}`);
  return isOwn ? subtractMergedRegions(part).map((piece) => piece.outline) : findMergedRegions(part, partId);
}

/** En punkt på kanten av ett område räknas till det. */
const REGION_EDGE_TOLERANCE_MM = 0.01;

/**
 * Delen man tryckte på, i delens eget plan: på en hopslagen del den ihopslagna
 * delen vars område punkten ligger i, t.ex. tillbyggnadens gavel i husets vägg,
 * och annars delen själv.
 */
export function findPartIdAt(part: Part, point: Vec2): string {
  const merged = Object.entries(part.mergedRegions ?? {}).find(([, polygons]) =>
    polygons.some((polygon) => isPointInPolygon(point, polygon, REGION_EDGE_TOLERANCE_MM)),
  );
  return merged?.[0] ?? part.id;
}
