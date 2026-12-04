import type { Vec3 } from '../geometry/vector';

/**
 * Hur ett objekt ändrar delar som hör till ett annat objekt, SPEC.md avsnitt 3.
 * Bara `removeRegion` finns än; klippning och borttagning kommer med taken.
 */
export interface RemoveRegionModifier {
  kind: 'removeRegion';
  /** Hela id:t på delen som ska få öppningen, t.ex. "S1/side-right". */
  targetPartId: string;
  /**
   * Området som tas bort, som punkter i objektets eget koordinatsystem. Det
   * läggs vinkelrätt mot delen, så det räcker att det ligger i ett plan parallellt med den.
   */
  region: Vec3[];
  /**
   * Delen får delas i flera bitar, t.ex. ett takfall som ett urtag går tvärs
   * över. Bitarna får id:n som "S1/roof~2". Annars läggs en sådan öppning inte på.
   */
  mayDivide?: boolean;
}

export type Modifier = RemoveRegionModifier;
