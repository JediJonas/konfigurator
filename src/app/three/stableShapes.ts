import { useState } from 'react';
import type { Polygon } from '../../core/geometry/polygon';
import type { Part } from '../../core/model/part';

/**
 * Delarna med samma kontur och hål som förut behåller de gamla listorna, så
 * att 3D-vyn kan behålla delens färdiga form i stället för att räkna och
 * ladda upp den igen. Flödet räknar alltid nya delar, men en ändring rör
 * oftast bara några av dem, t.ex. väggen där ett fönster flyttas.
 */
export function keepUnchangedShapes(previous: readonly Part[], next: readonly Part[]): Part[] {
  const previousById = new Map(previous.map((part) => [part.id, part]));
  return next.map((part) => {
    const before = previousById.get(part.id);
    if (!before || (before.outline === part.outline && before.holes === part.holes)) return part;
    const outline = arePolygonsEqual(before.outline, part.outline) ? before.outline : part.outline;
    const holes =
      part.holes.length === before.holes.length && part.holes.every((hole, index) => arePolygonsEqual(before.holes[index] ?? [], hole))
        ? before.holes
        : part.holes;
    return outline === part.outline && holes === part.holes ? part : { ...part, outline, holes };
  });
}

/** Delarna med konturer och hål som står kvar från förra gången när de inte har ändrats. */
export function useStableShapes(parts: Part[]): Part[] {
  const [state, setState] = useState({ source: parts, stable: parts });
  if (state.source === parts) return state.stable;
  // Värdet från förra visningen behövs; React tillåter att tillståndet sätts under visningen för det.
  const next = { source: parts, stable: keepUnchangedShapes(state.stable, parts) };
  setState(next);
  return next.stable;
}

function arePolygonsEqual(a: Polygon, b: Polygon): boolean {
  return a.length === b.length && a.every((point, index) => point.x === b[index]?.x && point.y === b[index]?.y);
}
