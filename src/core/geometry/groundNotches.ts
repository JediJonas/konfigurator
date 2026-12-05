import { signedArea } from './polygon';
import type { Polygon } from './polygon';
import type { Vec2 } from './vector';

/** Urtagen i en kontur som går ner till marken, t.ex. en ingång eller dörr från golvet. */
export interface GroundNotches {
  /** Varje urtag som en sluten slinga: konturens punkter från marken och upp runt urtaget ner till marken igen. Sista kanten, längs marken tillbaka till början, hör inte till konturen. */
  loops: Polygon[];
  /** Konturens kanter (kanten från punkt i till i + 1) som går runt något av urtagen. */
  edgeIndexes: Set<number>;
}

/**
 * Urtagen i konturen som börjar och slutar på marken, så att de kan räknas
 * som hål: stängda längs marken är de en slinga som går åt andra hållet än
 * konturen. Konturens yttre del, som också går från marken och tillbaka, går
 * åt samma håll och är inget urtag.
 */
export function findGroundNotches(outline: Polygon, isOnGround: (point: Vec2) => boolean): GroundNotches {
  const count = outline.length;
  const notches: GroundNotches = { loops: [], edgeIndexes: new Set() };
  const isGround = outline.map(isOnGround);
  const isGroundEdge = (index: number) => isGround[index] === true && isGround[(index + 1) % count] === true;
  const outlineTurn = Math.sign(signedArea(outline));
  for (let start = 0; start < count; start++) {
    // Ett urtag börjar i en punkt på marken där en kant lämnar marken.
    if (!isGround[start] || isGroundEdge(start)) continue;
    const indexes = [start];
    let index = (start + 1) % count;
    while (!isGround[index] && index !== start) {
      indexes.push(index);
      index = (index + 1) % count;
    }
    if (index === start) continue;
    indexes.push(index);
    const loop = indexes.map((pointIndex) => outline[pointIndex] as Vec2);
    if (Math.sign(signedArea(loop)) !== -outlineTurn) continue;
    notches.loops.push(loop);
    indexes.slice(0, -1).forEach((edgeIndex) => notches.edgeIndexes.add(edgeIndex));
  }
  return notches;
}
