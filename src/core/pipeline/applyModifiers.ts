import { addRegion, subtractRegion } from '../geometry/clipping';
import { invertRigidMatrix, transformPoint } from '../geometry/matrix';
import type { AddRegionModifier, Modifier, RemoveRegionModifier } from '../model/modifier';
import type { Polygon } from '../geometry/polygon';
import type { Part } from '../model/part';
import { PART_PIECE_SEPARATOR } from '../model/part';
import { signedArea } from '../geometry/polygon';

/** Påverkan från ett visst objekt, så att ett misslyckande kan visas på rätt objekt. */
export interface SourcedModifier {
  sourceInstanceId: string;
  modifier: Modifier;
}

export interface ModifiedParts {
  parts: Part[];
  /** Objekt vars påverkan inte gick att lägga på, t.ex. en öppning som skulle dela väggen. */
  failedInstanceIds: string[];
}

/**
 * Lägger på andra objekts påverkan på delarna, t.ex. öppningen där en
 * tillbyggnad möter huset. Områdena ligger i världen och fälls ner i delens
 * eget plan. En öppning som skulle dela delen i flera bitar läggs inte på;
 * delen behålls hel och objektet rapporteras, så att regelkontrollen kan säga till.
 */
export function applyModifiers(parts: readonly Part[], modifiers: readonly SourcedModifier[]): ModifiedParts {
  const failedInstanceIds: string[] = [];
  const modified = parts.flatMap((part) =>
    modifiers
      .filter((entry) => entry.modifier.targetPartId === part.id)
      .reduce<Part[]>(
        (current, entry) =>
          current.flatMap((piece) => {
            const result = entry.modifier.kind === 'addRegion' ? [addRegionTo(piece, entry.modifier)] : removeRegion(piece, entry.modifier);
            if (!result) failedInstanceIds.push(entry.sourceInstanceId);
            return result ?? [piece];
          }),
        [part],
      ),
  );
  return { parts: modified, failedInstanceIds };
}

/** Området fällt ner i delens eget plan. */
function regionOnPart(part: Part, region: Modifier['region']): Polygon {
  const toPart = invertRigidMatrix(part.transform);
  return region.map((point) => {
    const local = transformPoint(toPart, point);
    return { x: local.x, y: local.y };
  });
}

/** Delen med området tillagt. Når området inte fram till delen ges delen tillbaka som den var. */
function addRegionTo(part: Part, modifier: AddRegionModifier): Part {
  return { ...part, ...addRegion(part, regionOnPart(part, modifier.region)) };
}

/** Delen utan området, i bitar när påverkan får dela den (den största behåller id:t). Saknas när den skulle delas utan att få. */
function removeRegion(part: Part, modifier: RemoveRegionModifier): Part[] | undefined {
  const region = regionOnPart(part, modifier.region);
  const pieces = [...subtractRegion(part, region)].sort((a, b) => Math.abs(signedArea(b.outline)) - Math.abs(signedArea(a.outline)));
  if (pieces.length === 0 || (pieces.length > 1 && !modifier.mayDivide)) return undefined;
  const baseId = part.id;
  return pieces.map((piece, index) => ({
    ...part,
    id: index === 0 ? baseId : `${baseId}${PART_PIECE_SEPARATOR}${index + 1}`,
    outline: piece.outline,
    holes: piece.holes,
  }));
}
