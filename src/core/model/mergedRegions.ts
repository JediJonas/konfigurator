import { intersectRegion, subtractRegions } from '../geometry/clipping';
import type { ShapeWithHoles } from '../geometry/clipping';
import type { Polygon } from '../geometry/polygon';
import type { Part } from './part';
import { PART_PIECE_SEPARATOR } from './part';

/**
 * Områdena på en hopslagen del som kom från delen `partId` (`Part.mergedRegions`).
 * Saknas när delen inte har slagits ihop med `partId`, eller när det inte finns något område.
 */
export function findMergedRegions(part: Part, partId: string): Polygon[] | undefined {
  const own = Object.entries(part.mergedRegions ?? {})
    .filter(([id]) => isSamePart(id, partId))
    .flatMap(([, polygons]) => polygons);
  return own.length > 0 ? own : undefined;
}

/**
 * Den del av ytan som hör till `partId`: områdena för en del som slogs ihop med
 * denna, och annars hela delen. Ett fönster på en tillbyggnads gavel som står
 * i liv med husets vägg får alltså inte stå på husets del av väggen.
 */
export function clipToMergedPart(part: Part, partId: string): ShapeWithHoles[] {
  const regions = isSamePart(part.id, partId) ? undefined : findMergedRegions(part, partId);
  if (!regions) return [{ outline: [...part.outline], holes: part.holes.map((hole) => [...hole]) }];
  return regions.flatMap((region) => intersectRegion(part, region));
}

/** Delen utan det som slogs ihop med den, t.ex. husets vägg utan gavelspetsen. */
export function subtractMergedRegions(part: Part): ShapeWithHoles[] {
  const regions = Object.values(part.mergedRegions ?? {}).flat();
  return regions.length > 0 ? subtractRegions({ outline: part.outline, holes: [] }, regions) : [{ outline: [...part.outline], holes: [] }];
}

function isSamePart(id: string, partId: string): boolean {
  return id === partId || id.startsWith(`${partId}${PART_PIECE_SEPARATOR}`);
}
