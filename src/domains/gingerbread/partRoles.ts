import type { Part } from '../../core/model/part';

/**
 * Sorterna av delar som samverkan behöver känna igen (`Part.role`). Förut
 * lästes de ur id:t, t.ex. "roof-…" och "rim-…", vilket var ett osynligt
 * kontrakt mellan taket och vinkelrännorna.
 */
export const PART_ROLE = {
  /** Ett takfall, även tornspirans sidor. */
  roofFace: 'roofFace',
  /** Takskivan under ett platt tak eller en 8-sidig tornspira. */
  roofPlate: 'roofPlate',
  /** Kanten runt ett platt tak. */
  rim: 'rim',
} as const;

export type PartRole = (typeof PART_ROLE)[keyof typeof PART_ROLE];

export function hasRole(part: Pick<Part, 'role'>, ...roles: readonly PartRole[]): boolean {
  return roles.some((role) => part.role === role);
}
