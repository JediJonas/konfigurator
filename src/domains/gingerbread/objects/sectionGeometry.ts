import { clipByHalfPlanes } from '../../../core/geometry/halfPlane';
import { convexHull } from '../../../core/geometry/hull';
import { transformPoint } from '../../../core/geometry/matrix';
import type { Vec2, Vec3 } from '../../../core/geometry/vector';
import { vec2, vec3 } from '../../../core/geometry/vector';
import type { BuildContext } from '../../../core/model/objectType';
import { WALL_BESIDE, WALL_SURFACE } from '../socketKinds';
import type { RoofContext } from './roof/roofLayout';
import { buildRoofParts } from './roof/roofParts';
import type { SectionParams } from './sectionParams';
import { FLUSH_DEPTH_MM, isRoofTurned, MIN_SECTION_DEPTH_MM } from './sectionParams';

/**
 * Mått som sektionens delar, kopplingspunkter och regler delar på.
 * Koordinater: origo mitt på golvytan, x tvärs över, y uppåt och z längs huset.
 */

/** En tillbyggnad sitter mot en vägg och har ingen egen vägg eller takutsprång där. */
export function isExtension(context: BuildContext): boolean {
  return context.socket?.kind === WALL_SURFACE;
}

/**
 * En tillbyggnad i liv med väggen den sitter på, som byggs med Längd 0 (se
 * `FLUSH_DEPTH_MM` och `resolveSectionParams`).
 */
export function isFlushExtension(params: SectionParams, context: BuildContext): boolean {
  return isExtension(context) && params.depth === FLUSH_DEPTH_MM;
}

/** Parametrarna som sektionen byggs med: Längd 0 när en tillbyggnad står i liv med väggen. */
export function resolveSectionParams(params: SectionParams, context: BuildContext): SectionParams {
  return isExtension(context) && params.isFlush ? { ...params, depth: FLUSH_DEPTH_MM } : params;
}

/** Taken som har en gavel som kan bli en del av husets vägg. */
const FLUSH_ROOFS: readonly string[] = ['gable', 'mansard'];

/**
 * Om tillbyggnaden kan stå i liv med väggen (ägarens val): med sadeltak eller
 * mansardtak som inte är vridet, på en vägg där husets tak lutar ner mot väggen. Väggen har
 * då takfallen ovanför sig som alternativ.
 */
export function canStandFlush(params: SectionParams, context: BuildContext): boolean {
  const isUnderEave = (context.socket?.alternativePartIds?.length ?? 0) > 0;
  return isExtension(context) && isUnderEave && FLUSH_ROOFS.includes(params.roof) && !isRoofTurned(params);
}

/**
 * Fälten som sektionen inte visar: kryssrutan I liv med husets vägg finns bara
 * där tillbyggnaden kan stå så, och alltid när den står så, så att krysset går att ta bort.
 */
export function listHiddenSectionParams(params: SectionParams, context: BuildContext): string[] {
  return params.isFlush === true || canStandFlush(params, context) ? [] : ['isFlush'];
}

/** Om längden går att bygga: i liv med väggen bara där det går (`canStandFlush`). */
export function isDepthBuildable(params: SectionParams, context: BuildContext): boolean {
  return params.depth >= MIN_SECTION_DEPTH_MM || (isFlushExtension(params, context) && canStandFlush(params, context));
}

/** En sektion som står på fatet bredvid en annan sektions vägg. Den är ingen tillbyggnad och har alla sina väggar. */
export function isNeighbor(context: BuildContext): boolean {
  return context.socket?.kind === WALL_BESIDE;
}

/** Det taket och väggarna behöver veta om sammanhanget. */
export function roofContext(context: BuildContext, reachesIntoHost: boolean): RoofContext {
  return { thickness: context.thickness, isExtension: isExtension(context), reachesIntoHost };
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
  return buildRoofParts(params, roofContext(context, false)).flatMap((part) =>
    [0, context.thickness].flatMap((z) => part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, z)))),
  );
}
