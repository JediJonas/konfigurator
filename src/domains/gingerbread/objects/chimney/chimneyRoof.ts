import type { Mm, Vec3 } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { BuildContext } from '../../../../core/model/objectType';
import { isOverRidge, measureHostPitch } from '../roofMount';
import type { ChimneyParams } from './chimneyParams';

/** Så mycket får skorstenen gå förbi gränsen för avrundning. */
const RIDGE_LIMIT_TOLERANCE_MM = 0.01;

/**
 * Husets takyta under en skorsten på taket, längs lutningen från framsidans
 * utsida (s = 0). Står skorstenen över nocken fortsätter ytan nedför
 * takfallet på andra sidan (ägarens önskan, `Socket.continuation`). Utan nock
 * bakom takfallet, t.ex. på ett pulpettak, är avstånden oändliga.
 */
export interface RoofUnderChimney {
  /** Takfallets lutning i radianer. */
  pitch: number;
  /** Nocken, längs lutningen. */
  ridgeDistance: Mm;
  /** Lutningen nedför takfallet på andra sidan nocken, i radianer. */
  farPitch: number;
  /** Där takfallets egen del slutar vid nocken. */
  nearEnd: Mm;
  /** Där delen på andra sidan nocken börjar, längs takytan. Ytan mellan räknas som hel. */
  farStart: Mm;
  /** Takfallet på andra sidan nocken. */
  farPartId?: string;
}

/** Ett takfall utan nock bakom sig, t.ex. i tester. */
export function roofWithoutRidge(pitch: number): RoofUnderChimney {
  return { pitch, ridgeDistance: Number.POSITIVE_INFINITY, farPitch: pitch, nearEnd: Number.POSITIVE_INFINITY, farStart: Number.POSITIVE_INFINITY };
}

/** Steget för avståndet från takfoten, som i fältet. */
const EAVE_DISTANCE_STEP_MM = 5;

/** Avståndet och djupet, det som behövs för att hitta takytan under skorstenen. */
type ChimneyPlacement = Pick<ChimneyParams, 'eaveDistance' | 'depth'>;

/**
 * Var skorstenen står, längs lutningen från takfoten. Avståndet går i steg om
 * 5 mm, så att mitten sällan hamnar precis på nocken. Ett avstånd mindre än ett
 * steg förbi läget där mitten står på nocken ställer den därför precis där
 * (ägarens önskan), så att det sista steget centrerar den över nocken.
 */
export function mountedEaveDistance(params: ChimneyPlacement, context: BuildContext): Mm {
  const centered = centeredEaveDistance(params, context);
  return centered === undefined ? params.eaveDistance : Math.min(params.eaveDistance, centered);
}

/** Sant när skorstenen står mer än ett steg förbi läget där mitten står på nocken. */
export function isPastRidgeLimit(params: ChimneyPlacement, context: BuildContext): boolean {
  const centered = centeredEaveDistance(params, context);
  return centered !== undefined && params.eaveDistance >= centered + EAVE_DISTANCE_STEP_MM - RIDGE_LIMIT_TOLERANCE_MM;
}

/** Avståndet från takfoten där skorstenens mitt står precis på nocken. Saknas utan nock bakom takfallet. */
function centeredEaveDistance(params: ChimneyPlacement, context: BuildContext): Mm | undefined {
  const continuation = context.socket?.continuation;
  const pitch = measureHostPitch(context);
  if (!continuation || !isOverRidge(continuation, pitch)) return undefined;
  return continuation.v - params.depth / 2 / Math.cos(pitch);
}

export function describeRoofUnderChimney(params: ChimneyPlacement, context: BuildContext): RoofUnderChimney {
  const pitch = measureHostPitch(context);
  const socket = context.socket;
  const continuation = socket?.continuation;
  if (!socket || !continuation || !isOverRidge(continuation, pitch)) return roofWithoutRidge(pitch);
  const eaveDistance = mountedEaveDistance(params, context);
  const ridgeDistance = continuation.v - eaveDistance;
  return {
    pitch,
    ridgeDistance,
    farPitch: continuation.bendRadians - pitch,
    nearEnd: Math.max(...socket.bounds.map((point) => point.y)) - eaveDistance,
    farStart: ridgeDistance + Math.max(0, continuation.startDistance),
    farPartId: continuation.ownerPartId,
  };
}

/** Hur långt in mot nocken, vågrätt från framsidans utsida, nocken ligger. */
export function ridgeDepth(roof: RoofUnderChimney): Mm {
  return roof.ridgeDistance * Math.cos(roof.pitch);
}

/** Takytans höjd över framsidans fot, `inward` mm vågrätt in mot nocken. */
export function roofHeightAt(roof: RoofUnderChimney, inward: Mm): Mm {
  const ridge = ridgeDepth(roof);
  if (inward <= ridge) return inward * Math.tan(roof.pitch);
  return ridge * Math.tan(roof.pitch) - (inward - ridge) * Math.tan(roof.farPitch);
}

/** Avståndet längs takytan till `inward` mm vågrätt in mot nocken. */
export function alongRoofAt(roof: RoofUnderChimney, inward: Mm): Mm {
  const ridge = ridgeDepth(roof);
  if (inward <= ridge) return inward / Math.cos(roof.pitch);
  return roof.ridgeDistance + (inward - ridge) / Math.cos(roof.farPitch);
}

/** En punkt på husets takyta, `alongSlope` längs den från framsidans utsida, även över nocken. */
export function pointOnRoof(roof: RoofUnderChimney, x: Mm, alongSlope: Mm): Vec3 {
  if (alongSlope <= roof.ridgeDistance) return vec3(x, alongSlope * Math.sin(roof.pitch), -alongSlope * Math.cos(roof.pitch));
  const atRidge = pointOnRoof(roof, x, roof.ridgeDistance);
  const beyond = alongSlope - roof.ridgeDistance;
  return vec3(x, atRidge.y - beyond * Math.sin(roof.farPitch), atRidge.z - beyond * Math.cos(roof.farPitch));
}
