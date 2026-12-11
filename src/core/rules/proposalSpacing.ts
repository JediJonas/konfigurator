import { overlapArea } from '../geometry/clipping';
import { growConvexHull } from '../geometry/hull';
import { invertRigidMatrix } from '../geometry/matrix';
import type { Mm } from '../geometry/vector';
import { isPieceOf } from '../model/part';
import type { PlacedInstance } from '../pipeline/placeInstances';
import { projectOnto } from './surfaceRules';

/** Så mycket som får överlappa, i mm², för avrundningen i den förstorade ytans rundade hörn. */
const SPACING_TOLERANCE_MM2 = 0.5;

/**
 * Sant när det objektet tar av ytan på en del ligger minst `spacing` från det
 * andra objekt tar av samma del, t.ex. ett nytt fönster minst 10 mm från en dörr.
 * Bara objekt vars typ också håller avstånd (`proposalSpacing`) räknas, så att
 * t.ex. en dörr fortfarande kan stå tätt under en verandas tak. Ytorna jämförs
 * i delens plan, och objektets yta förstoras med avståndet.
 */
export function isSpacedFromOthers(placed: readonly PlacedInstance[], instanceId: string, spacing: Mm): boolean {
  const entry = placed.find((candidate) => candidate.instance.id === instanceId);
  if (!entry) return true;
  const parts = placed.flatMap((candidate) => candidate.parts);
  return entry.surfaceAreas.every((area) => {
    const part = parts.find((candidate) => isPieceOf(candidate, area.targetPartId));
    if (!part) return true;
    const toPart = invertRigidMatrix(part.transform);
    const grown = growConvexHull(projectOnto(toPart, area.coveredRegion), spacing);
    return placed.every(
      (other) =>
        other === entry ||
        other.objectType.proposalSpacing === undefined ||
        other.surfaceAreas.every(
          (otherArea) =>
            otherArea.targetPartId !== area.targetPartId || overlapArea(grown, projectOnto(toPart, otherArea.coveredRegion)) <= SPACING_TOLERANCE_MM2,
        ),
    );
  });
}
