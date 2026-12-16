import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import { vec2, vec3 } from '../../../../core/geometry/vector';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import { CLEARANCE_MM } from '../clearance';
import { planeMatrix, rectangle } from '../uprightPart';

/**
 * Trappan har två sidor som står upprätt på fatet, med trappsteg i
 * sågtandsform, och lika stora trappsteg som ligger ovanpå dem (ägarens val).
 * Den är byggd för sig, så att t.ex. en veranda kan få samma trappa vid sin öppna kant.
 */

/** Så många steg trappan kan ha. */
export const MAX_STAIR_STEPS = 5;
/** Varje trappsteg är så djupt (ägarens val). */
export const STAIR_TREAD_DEPTH_MM = 10;
/** Trappan är så mycket bredare än öppningen på varje sida (ägarens val). */
export const STAIR_SIDE_MARGIN_MM = CLEARANCE_MM;
/**
 * Varje steg är två tjocklekar högt: trappsteget ovanpå och en tjocklek av
 * sidan under det, så att sidorna syns mellan stegen.
 */
export const STAIR_RISE_PER_THICKNESS = 2;

/** Trappstegets framkant i `rectangle`: från (bredd, djup) till (0, djup), längst ut från väggen. */
const TREAD_FRONT_EDGE = 2;

export interface StairSize {
  /** Öppningens bredd; trappan är bredare med `sideMargin` på varje sida. */
  openingWidth: Mm;
  stepCount: number;
  /** Delarnas tjocklek. */
  thickness: Mm;
  /** Så mycket bredare än öppningen trappan är på varje sida; `STAIR_SIDE_MARGIN_MM` om inget anges. Verandans trappa är lika bred som ingången. */
  sideMargin?: Mm;
}

/** Trappans låda i öppningens koordinater: x längs väggen från mitten, y uppåt från fatet och z utåt från väggens utsida. */
export interface StairBox {
  halfWidth: Mm;
  height: Mm;
  depth: Mm;
}

/** Varje stegs höjd. */
export function stairRise(thickness: Mm): Mm {
  return STAIR_RISE_PER_THICKNESS * thickness;
}

/** Översta stegets höjd över fatet, där öppningens underkant ligger. */
export function stairHeight(stepCount: number, thickness: Mm): Mm {
  return Math.max(0, stepCount) * stairRise(thickness);
}

export function describeStairBox({ openingWidth, stepCount, thickness, sideMargin = STAIR_SIDE_MARGIN_MM }: StairSize): StairBox {
  return { halfWidth: openingWidth / 2 + sideMargin, height: stairHeight(stepCount, thickness), depth: stepCount * STAIR_TREAD_DEPTH_MM };
}

/** Sidorna och trappstegen, nerifrån. */
export function buildStairParts(instanceId: string, size: StairSize): Part[] {
  if (size.stepCount <= 0) return [];
  return [...buildStairSides(instanceId, size), ...buildStairTreads(instanceId, size)];
}

/**
 * Sidan sedd från sidan: x utåt från väggen och y uppåt. Varje steg har sin
 * ovankant en tjocklek under stegets höjd, där trappsteget ligger.
 */
export function stairSideOutline({ stepCount, thickness }: StairSize): Vec2[] {
  const rise = stairRise(thickness);
  const points: Vec2[] = [vec2(0, 0), vec2(stepCount * STAIR_TREAD_DEPTH_MM, 0)];
  for (let step = 1; step <= stepCount; step += 1) {
    const front = (stepCount - step + 1) * STAIR_TREAD_DEPTH_MM;
    const top = step * rise - thickness;
    points.push(vec2(front, top), vec2(front - STAIR_TREAD_DEPTH_MM, top));
  }
  return points;
}

/** Två lika sidor, kant i kant med trappstegens ändar. Tjockleken går mot −x. */
function buildStairSides(instanceId: string, size: StairSize): Part[] {
  const { halfWidth } = describeStairBox(size);
  const outline = stairSideOutline(size);
  const sideAt = (id: string, outerX: Mm, isOuterAtZero: boolean): Part => ({
    id: `${instanceId}/${id}`,
    sourceInstanceId: instanceId,
    labelKey: 'part.stairSide',
    outline,
    holes: [],
    thickness: size.thickness,
    // Lokalt x utåt från väggen och y uppåt.
    transform: planeMatrix(vec3(0, 0, 1), vec3(0, 1, 0), vec3(outerX, 0, 0)),
    buildStep: BUILD_STEP.details,
    // Kristyren går bara i hörnet mot väggen (ägarens val), på sidans utsida.
    edgeBeadEdges: [outline.length - 1],
    isEdgeBeadOnBack: isOuterAtZero,
  });
  return [sideAt('stair-side-left', -halfWidth + size.thickness, false), sideAt('stair-side-right', halfWidth, true)];
}

/** Lika stora trappsteg ovanpå sidorna, understa längst ut. Varje steg ligger med ovansidan i stegets höjd; tjockleken går nedåt. */
function buildStairTreads(instanceId: string, size: StairSize): Part[] {
  const { halfWidth } = describeStairBox(size);
  const rise = stairRise(size.thickness);
  return Array.from({ length: size.stepCount }, (_, index) => ({
    id: `${instanceId}/stair-tread-${index + 1}`,
    sourceInstanceId: instanceId,
    labelKey: 'part.stairTread',
    outline: rectangle(halfWidth * 2, STAIR_TREAD_DEPTH_MM),
    holes: [],
    thickness: size.thickness,
    // Lokalt x längs väggen och y utåt.
    transform: planeMatrix(vec3(1, 0, 0), vec3(0, 0, 1), vec3(-halfWidth, (index + 1) * rise, (size.stepCount - index - 1) * STAIR_TREAD_DEPTH_MM)),
    buildStep: BUILD_STEP.details,
    // Kristyren går i en rak linje längs stegets framkant på ovansidan (z = 0), ända ut i hörnen (ägarens val).
    edgeBeadEdges: [TREAD_FRONT_EDGE],
    isEdgeBeadOnBack: true,
  }));
}
