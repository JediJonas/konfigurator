import { intersectRegion, subtractRegions } from '../../core/geometry/clipping';
import type { ShapeWithHoles } from '../../core/geometry/clipping';
import { isPointInPolygon } from '../../core/geometry/hull';
import type { Polygon } from '../../core/geometry/polygon';
import { vec2 } from '../../core/geometry/vector';
import type { InsideRegions } from '../../core/model/part';

/** En punkt på kanten av ett område räknas inte som inne i det; trianglarnas mitt ligger aldrig där. */
const REGION_EDGE_TOLERANCE_MM = 0;

/**
 * Delens form delad längs gränserna för områdena där sidorna vetter in, så
 * att varje triangel i 3D-vyn ligger helt inne i eller helt utanför varje område.
 */
export function splitAlongInsideRegions(shape: ShapeWithHoles, regions: InsideRegions | undefined): ShapeWithHoles[] {
  if (!regions) return [shape];
  return splitAlongRegions(shape, [...regions.atZero, ...regions.atThickness]);
}

/** Formen delad längs gränserna för områdena, t.ex. det som är markerat. */
export function splitAlongRegions(shape: ShapeWithHoles, regions: readonly Polygon[]): ShapeWithHoles[] {
  return regions.reduce<ShapeWithHoles[]>(
    (pieces, region) => pieces.flatMap((piece) => [...intersectRegion(piece, region), ...subtractRegions(piece, [region])]),
    [shape],
  );
}

/** Om en punkt ligger inne i något av områdena. */
export function isInsideAny(regions: readonly Polygon[], x: number, y: number): boolean {
  return regions.some((region) => isPointInPolygon(vec2(x, y), region, REGION_EDGE_TOLERANCE_MM));
}

/** Om en punkt på sidan vid z = 0 eller vid tjockleken vetter in i det som byggs. */
export function isInsideAt(regions: InsideRegions, side: 'atZero' | 'atThickness', x: number, y: number): boolean {
  return regions[side].some((region: Polygon) => isPointInPolygon(vec2(x, y), region, REGION_EDGE_TOLERANCE_MM));
}
