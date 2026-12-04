import type { Mm, Vec3 } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { BuildContext, SurfaceArea } from '../../../../core/model/objectType';
import type { DormerParams } from './dormerParams';
import type { DormerShape } from './dormerShape';

/**
 * Takkupa i liv med väggen (ägarens önskan): med avståndet 0 från takfoten
 * står kupans framvägg i samma plan som väggen under takfallet, som en
 * frontespis. Framväggen slås ihop med väggen till en bit, husets tak tas bort
 * framför och under kupan (`dormerNotchOnRoof`) och kupans tak går ut över
 * väggen. Avståndet 0 betyder mot väggen, som för skorstenen.
 */
export const FLUSH_EAVE_DISTANCE_MM = 0;

/** Så här mycket av väggen under kupan räknas in i bryggan mellan väggen och framväggen, så att de blir en bit. */
export const BRIDGE_OVERLAP_MM = 1;
/** Remsan av väggen under bryggan som måste finnas, så att kupan inte står utanför väggens ände. */
const WALL_STRIP_MM = 2;

/** Sant när kupan står i liv med väggen under takfallet. Takfall utan vägg under, t.ex. mansardtakets övre, har inget sådant läge. */
export function isFlushWithWall(params: DormerParams, context: BuildContext): boolean {
  return params.eaveDistance === FLUSH_EAVE_DISTANCE_MM && wallBelowId(context) !== undefined;
}

/** Väggen under takfallet, som en kupa i liv med väggen slås ihop med. */
export function wallBelowId(context: BuildContext): string | undefined {
  const socket = context.socket;
  return socket?.supportEdgeV === undefined ? undefined : socket.alternativePartIds?.[0];
}

/** Hur långt uppför takfallet från takfoten kupans framvägg står: rakt ovanför väggens utsida när den står i liv med väggen. */
export function mountedEaveDistance(params: DormerParams, context: BuildContext): Mm {
  return isFlushWithWall(params, context) ? (context.socket?.supportEdgeV ?? params.eaveDistance) : params.eaveDistance;
}

/** Var takets undersida ligger under framväggens nederkant, rakt ovanför väggens utsida. Väggens överkant ligger mellan den och ovansidan. */
function roofUndersideBelow(shape: DormerShape): Mm {
  return -shape.roofContext.thickness / Math.cos(shape.hostPitch);
}

/** En rektangel över kupans bredd på väggens utsida (z = 0) i kupans koordinater. */
function acrossDormer(params: DormerParams, bottom: Mm, top: Mm): Vec3[] {
  const half = params.width / 2;
  return [vec3(-half, bottom, 0), vec3(half, bottom, 0), vec3(half, top, 0), vec3(-half, top, 0)];
}

/**
 * Bryggan mellan väggens överkant och framväggens nederkant (takets ovansida),
 * i kupans koordinater. Den går ner förbi takets undersida, så att den når in i väggen.
 */
export function flushBridge(params: DormerParams, shape: DormerShape): Vec3[] {
  return acrossDormer(params, roofUndersideBelow(shape) - BRIDGE_OVERLAP_MM, 0);
}

/**
 * Kupan i liv med väggen tar väggen under sig: en remsa under bryggan ska
 * ligga på väggen (inte förbi dess ände) och får inte täckas av något annat,
 * t.ex. en skorsten mot väggen.
 */
export function describeWallBelow(params: DormerParams, context: BuildContext, shape: DormerShape): SurfaceArea[] {
  const targetPartId = wallBelowId(context);
  if (!targetPartId || !isFlushWithWall(params, context)) return [];
  const top = roofUndersideBelow(shape) - BRIDGE_OVERLAP_MM;
  const strip = acrossDormer(params, top - WALL_STRIP_MM, top);
  return [{ targetPartId, solidRegion: strip, coveredRegion: strip }];
}
