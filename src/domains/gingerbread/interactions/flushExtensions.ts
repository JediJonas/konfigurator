import { addRegion } from '../../../core/geometry/clipping';
import { invertRigidMatrix, transformPoint } from '../../../core/geometry/matrix';
import type { Vec2 } from '../../../core/geometry/vector';
import { vec2, vec3 } from '../../../core/geometry/vector';
import type { Part } from '../../../core/model/part';
import { isPieceOf } from '../../../core/model/part';
import type { InteractionResolver } from '../../../core/pipeline/interaction';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';
import { SECTION_TYPE_ID } from '../objects/section';
import { FLUSH_GABLE_ID } from '../objects/sectionWalls';
import { isFlushExtension } from '../objects/sectionGeometry';
import type { SectionParams } from '../objects/sectionParams';

/**
 * Tillbyggnad i liv med väggen (ägarens önskan, som en frontespis): gaveln
 * står i värdens väggs plan och slås ihop med väggen till en bit, med
 * gavelns fönsterhål. Det som sitter i gaveln sitter då i den sammanslagna väggen.
 */
export const flushExtensionResolver: InteractionResolver = {
  id: 'gb.flushExtensions',
  affectsSurfaces: false,
  resolve: (placed, parts) => placed.filter(isFlush).reduce<Part[]>((current, entry) => mergeGableIntoWall(entry, current), [...parts]),
};

function isFlush(entry: PlacedInstance): boolean {
  return entry.instance.type === SECTION_TYPE_ID && isFlushExtension(entry.params as SectionParams, entry.context);
}

function mergeGableIntoWall(entry: PlacedInstance, parts: Part[]): Part[] {
  const wallId = entry.socket?.ownerPartId;
  const gable = parts.find((part) => part.id === `${entry.instance.id}/${FLUSH_GABLE_ID}`);
  const wall = wallId ? parts.find((part) => isPieceOf(part, wallId)) : undefined;
  if (!gable || !wall) return parts;
  const toWall = invertRigidMatrix(wall.transform);
  const onWall = (points: readonly Vec2[]) =>
    points.map((point) => {
      const local = transformPoint(toWall, transformPoint(gable.transform, vec3(point.x, point.y, 0)));
      return vec2(local.x, local.y);
    });
  const merged = addRegion(wall, onWall(gable.outline));
  const joined: Part = {
    ...wall,
    outline: merged.outline,
    holes: [...merged.holes, ...gable.holes.map(onWall)],
    mergedPartIds: [...(wall.mergedPartIds ?? []), gable.id],
    mergedRegions: { ...wall.mergedRegions, [gable.id]: [onWall(gable.outline)] },
  };
  return parts.flatMap((part) => (part === gable ? [] : part === wall ? [joined] : [part]));
}
