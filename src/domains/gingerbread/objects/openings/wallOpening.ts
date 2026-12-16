import type { Matrix4 } from '../../../../core/geometry/matrix';
import { basisMatrix } from '../../../../core/geometry/matrix';
import type { Polygon } from '../../../../core/geometry/polygon';
import type { Mm, Vec3 } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { BuildContext, Socket } from '../../../../core/model/objectType';
import { CLEARANCE_MM } from '../clearance';

/**
 * Så mycket hel vägg som måste finnas runt ett fönster eller en dörr, mot
 * väggens kanter, mot andra öppningar och mot hål där andra sektioner möter
 * väggen (SPEC.md avsnitt 5, `minClearance`). Samma i alla väggar, även i en
 * takkupas framvägg (ägarens val, `CLEARANCE_MM`).
 */
export const OPENING_MARGIN_MM = CLEARANCE_MM;

/** Så långt utanför väggens utsida en yta att trycka på ligger, så att ett tryck träffar den och inte väggen bakom. */
const PICK_OFFSET_MM = 0.1;

/**
 * En bit vägg som hör till fönstret eller dörren, t.ex. spröjsen eller en dörr
 * som inte skärs ut, som en yta att trycka på för att välja objektet (`ObjectType.pickRegions`).
 */
export function toPickRegion(polygon: Polygon): Vec3[] {
  return polygon.map((point) => vec3(point.x, point.y, PICK_OFFSET_MM));
}

/** Fönster och dörrar föreslås i jämna mått, som fälten. */
export const OPENING_SIZE_STEP_MM = 5;

/**
 * Fönster och dörrar sitter i väggens plan: eget x längs väggen, y uppåt och
 * z utåt, med origo på väggens utsida i golvhöjd. Kopplingspunktens u går åt
 * andra hållet än väggen (se `sectionSockets.ts`), så eget x är −u.
 */
export function wallOpeningMountMatrix(): Matrix4 {
  return basisMatrix(vec3(-1, 0, 0), vec3(0, 0, 1), vec3(0, 1, 0), vec3(0, 0, 0));
}

/** Delen som öppningen tas upp i: väggen objektet sitter på. */
export function targetWallId(context: BuildContext): string | undefined {
  return context.socket?.ownerPartId;
}

/**
 * Väggens höjd vid hörnen, där den är lägst: det lägsta av överkantens
 * punkter i kopplingspunktens yta. Förslagen räknar fönstrens mått från den.
 */
export function eaveHeightOf(socket: Socket): Mm {
  const tops = socket.bounds.map((point) => point.y).filter((height) => height > 0);
  return tops.length > 0 ? Math.min(...tops) : 0;
}

export function roundToStep(value: Mm, minimum: Mm): Mm {
  return Math.max(minimum, Math.round(value / OPENING_SIZE_STEP_MM) * OPENING_SIZE_STEP_MM);
}
