import { clipByHalfPlanes } from '../../../core/geometry/halfPlane';
import { convexHull, isPointInPolygon } from '../../../core/geometry/hull';
import { transformPoint } from '../../../core/geometry/matrix';
import type { Vec2, Vec3 } from '../../../core/geometry/vector';
import { vec2, vec3 } from '../../../core/geometry/vector';
import type { BuildContext } from '../../../core/model/objectType';
import { WALL_BESIDE, WALL_SURFACE } from '../socketKinds';
import type { RoofContext } from './roof/roofLayout';
import { buildRoofParts } from './roof/roofParts';
import type { SectionParams } from './sectionParams';

/**
 * Mått som sektionens delar, kopplingspunkter och regler delar på.
 * Koordinater: origo mitt på golvytan, x tvärs över, y uppåt och z längs huset.
 */

/** En tillbyggnad sitter mot en vägg och har ingen egen vägg eller takutsprång där. */
export function isExtension(context: BuildContext): boolean {
  return context.socket?.kind === WALL_SURFACE;
}

/** En sektion som står på fatet bredvid en annan sektions vägg. Den är ingen tillbyggnad och har alla sina väggar. */
export function isNeighbor(context: BuildContext): boolean {
  return context.socket?.kind === WALL_BESIDE;
}

/** Så långt utanför värdens tak sett mot väggen som taket på en sektion bredvid får nå och ändå läggas i vinkelränna. */
const VALLEY_FIT_TOLERANCE_MM = 0.01;

/**
 * Det taket och väggarna behöver veta om sammanhanget. Taket på en sektion
 * bredvid som når upp i värdens tak läggs som en tillbyggnads tak, i vinkelränna
 * (`hasRoofInValley`); väggarna är kvar som de är.
 */
export function roofContext(params: SectionParams, context: BuildContext, reachesIntoHost: boolean): RoofContext {
  return { thickness: context.thickness, isExtension: isExtension(context) || hasRoofInValley(params, context), reachesIntoHost };
}

/**
 * Om en sektion bredvid en vägg har sitt tak i vinkelränna mot värdens tak, som
 * en tillbyggnad: när taket, inom sektionens väggar och sett rakt mot väggen,
 * ryms inom värdens vägg och tak (kopplingspunktens `topBounds`). Taket når då
 * upp i värdens tak och förlängs in över det, i stället för att sluta vid
 * värdens takfot. Ett högre torn har sitt tak ovanför och kapas mot värden som förut.
 */
export function hasRoofInValley(params: SectionParams, context: BuildContext): boolean {
  const topBounds = context.socket?.topBounds;
  if (!isNeighbor(context) || !topBounds) return false;
  const asExtension: RoofContext = { thickness: context.thickness, isExtension: true, reachesIntoHost: false };
  const offset = context.attachment?.u ?? 0;
  // Sektionens x går mot −u, med väggens mitt vid x = läget (se `sectionSockets.ts`).
  return roofSeenAgainstWall(params, asExtension).every((point) => isPointInPolygon(vec2(offset - point.x, point.y), topBounds, VALLEY_FIT_TOLERANCE_MM));
}

/** Takets hörn sett bakifrån mot väggen (x, höjd), inom sektionens väggar. */
export function roofSeenAgainstWall(params: SectionParams, context: RoofContext): Vec2[] {
  const halfWidth = params.width / 2;
  const corners = buildRoofParts(params, context).flatMap((part) =>
    [0, context.thickness].flatMap((z) => part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, z)))),
  );
  return clipByHalfPlanes(convexHull(corners.map((corner) => vec2(corner.x, corner.y))), [
    { normal: vec2(1, 0), offset: halfWidth },
    { normal: vec2(-1, 0), offset: halfWidth },
  ]);
}

/**
 * Takets alla hörn på både undersidan och ovansidan, i sektionens
 * koordinater. En tillbyggnads tak räknas som om det slutade mot värdens vägg.
 */
export function listRoofCorners(params: SectionParams, context: BuildContext): Vec3[] {
  return buildRoofParts(params, roofContext(params, context, false)).flatMap((part) =>
    [0, context.thickness].flatMap((z) => part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, z)))),
  );
}
