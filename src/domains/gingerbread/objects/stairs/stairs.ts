import type { Mm } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import { CLEARANCE_MM } from '../clearance';
import { planeMatrix, rectangle } from '../uprightPart';

/**
 * Trappan är staplade plattor som ligger platt på fatet framför en öppning
 * (ägarens val): varje platta är ett steg, en tjocklek hög, och understa
 * plattan är djupast. Den är byggd för sig, så att t.ex. en veranda kan få
 * samma trappa vid sin öppna kant.
 */

/** Så många steg trappan kan ha. */
export const MAX_STAIR_STEPS = 5;
/** Varje steg är så djupt, räknat från steget ovanför (ägarens val). */
export const STAIR_TREAD_DEPTH_MM = 10;
/** Trappan är så mycket bredare än öppningen på varje sida (ägarens val). */
export const STAIR_SIDE_MARGIN_MM = CLEARANCE_MM;

export interface StairSize {
  /** Öppningens bredd; trappan är bredare med `STAIR_SIDE_MARGIN_MM` på varje sida. */
  openingWidth: Mm;
  stepCount: number;
  /** Plattornas tjocklek, som också är varje stegs höjd. */
  thickness: Mm;
}

/** Trappans låda i öppningens koordinater: x längs väggen från mitten, y uppåt från fatet och z utåt från väggens utsida. */
export interface StairBox {
  halfWidth: Mm;
  height: Mm;
  depth: Mm;
}

/** Översta stegets höjd över fatet, där öppningens underkant ligger. */
export function stairHeight(stepCount: number, thickness: Mm): Mm {
  return Math.max(0, stepCount) * thickness;
}

export function describeStairBox({ openingWidth, stepCount, thickness }: StairSize): StairBox {
  return { halfWidth: openingWidth / 2 + STAIR_SIDE_MARGIN_MM, height: stairHeight(stepCount, thickness), depth: stepCount * STAIR_TREAD_DEPTH_MM };
}

/**
 * Plattorna nerifrån, Trappsteg 1 först. Varje platta ligger med bakkanten
 * mot väggens utsida (z = 0) och sin ovansida i stegets höjd; tjockleken går nedåt.
 */
export function buildStairSteps(instanceId: string, size: StairSize): Part[] {
  const { halfWidth } = describeStairBox(size);
  const steps = Array.from({ length: Math.max(0, size.stepCount) }, (_, index) => index);
  return steps.map((index) => {
    const depth = (size.stepCount - index) * STAIR_TREAD_DEPTH_MM;
    const top = (index + 1) * size.thickness;
    return {
      id: `${instanceId}/stair-${index + 1}`,
      sourceInstanceId: instanceId,
      labelKey: `part.stairStep${index + 1}`,
      outline: rectangle(halfWidth * 2, depth),
      holes: [],
      thickness: size.thickness,
      // Lokalt x längs väggen, y utåt och tjockleken nedåt från ovansidan.
      transform: planeMatrix(vec3(1, 0, 0), vec3(0, 0, 1), vec3(-halfWidth, top, 0)),
      buildStep: BUILD_STEP.details,
    };
  });
}
