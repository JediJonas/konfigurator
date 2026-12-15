import { transformPoint } from '../../../../core/geometry/matrix';
import { boundsOf } from '../../../../core/geometry/polygon';
import type { Vec3 } from '../../../../core/geometry/vector';
import { cross3, dot3, length3, subtract3, vec2, vec3 } from '../../../../core/geometry/vector';
import type { Instance } from '../../../../core/model/design';
import type { BuildContext, Frame3, Socket } from '../../../../core/model/objectType';
import { ROOF_SURFACE } from '../../socketKinds';
import { isExtension, roofContext } from '../sectionGeometry';
import type { SectionParams } from '../sectionParams';
import { ROOF_GROUP_KEY, SLOPED_ROOFS } from '../sectionParams';
import type { WallSide } from '../sectionWalls';
import { listWallSides } from '../sectionWalls';
import type { PartDraft } from '../uprightPart';
import { uprightDirections } from '../uprightPart';
import { wallNumberOf } from '../wallNumbers';
import { pitchOfNormal } from '../roofMount';
import { buildRoofParts } from './roofParts';
import { hasRole, PART_ROLE } from '../../partRoles';

/** Ett takfall räknas som vänt mot en vägg när det lutar ner mer mot den än så (cosinus för vinkeln sett uppifrån). */
const FACING_WALL_MIN_COSINE = 0.5;
/** Början på takfallens namn, Sida 1, Sida 2 … */
const FACE_LABEL_BASE = 'socket.roofFace';
/** Ett takfall som lutar mot värden på en tillbyggnad numreras efter dem som lutar mot väggarna. */
const TOWARD_HOST_ORDER = 99;

/**
 * En kopplingspunkt per takfall med lutning, för takkupor. Platta tak och
 * tornspiror har inga (SPEC.md avsnitt 5, `excludes`).
 *
 * Punkten ligger på takfallets ovansida. Origo är mitt på takfoten, `u` går
 * vågrätt längs takfoten och u × normal uppför takfallet, så att punktens
 * (u, v) är läge längs taket och avstånd från takfoten mätt längs lutningen.
 * Som för väggarna går u åt vänster sett utifrån, och panelen vänder tecknet.
 * Ytan är takfallet som det ser ut på ritningen, med takutsprången.
 */
export function buildRoofSurfaceSockets(instance: Instance, params: SectionParams, context: BuildContext): Socket[] {
  if (!SLOPED_ROOFS.includes(params.roof)) return [];
  const sides = listWallSides(params, isExtension(context));
  const faces = buildRoofParts(params, roofContext(context, false)).filter((draft) => hasRole(draft, PART_ROLE.roofFace));
  const labelKeys = numberFaces(faces, sides);
  const sockets = faces.map((draft, index) => ({
    ...roofFaceSocket(instance, draft, context.thickness, sides),
    labelKey: labelKeys[index] ?? FACE_LABEL_BASE,
  }));
  return sockets.map((socket) => withRidge(withContinuation(socket, sockets), sockets));
}

/** Mansardtakets nedre takfall fortsätter i det övre på samma sida, ovanför brytlinjen. */
const CONTINUING_FACE_IDS: Record<string, string> = {
  'roof-lower-right': 'roof-upper-right',
  'roof-lower-left': 'roof-upper-left',
};

/**
 * Ett nedre takfall på ett mansardtak fortsätter i det övre, så att en kupa
 * kan gå över brytlinjen (ägarens önskan). Knycken ligger där takfallens
 * ovansidor möts; det övre takfallets del börjar en bit därifrån, efter skåran mellan skivorna.
 */
function withContinuation(socket: Socket, sockets: readonly Socket[]): Socket {
  const next = sockets.find((candidate) => candidate.id === CONTINUING_FACE_IDS[socket.id]);
  if (!next?.ownerPartId) return socket;
  const upSlope = upSlopeOf(socket.frame);
  const nextNormal = unit(next.frame.normal);
  const v = dot3(nextNormal, subtract3(next.frame.origin, socket.frame.origin)) / dot3(nextNormal, upSlope);
  const bend = subtract3(next.frame.origin, add3(socket.frame.origin, scale3(upSlope, v)));
  return {
    ...socket,
    continuation: {
      ownerPartId: next.ownerPartId,
      v,
      bendRadians: pitchOfNormal(socket.frame.normal) - pitchOfNormal(next.frame.normal),
      startDistance: dot3(bend, upSlopeOf(next.frame)),
    },
  };
}

/** Takfallen som möts i en nock, på sadeltaket och mansardtakets övre. */
const RIDGE_FACE_IDS: Record<string, string> = {
  'roof-right': 'roof-left',
  'roof-left': 'roof-right',
  'roof-upper-right': 'roof-upper-left',
  'roof-upper-left': 'roof-upper-right',
};

/**
 * Ett takfall som möter ett annat i nocken fortsätter över den, nedför det
 * andra, så att en skorsten kan stå över nocken (ägarens önskan). Knycken
 * ligger där ovansidorna möts; det andra takfallets del börjar där dess
 * ovansida slutar vid nocken.
 */
function withRidge(socket: Socket, sockets: readonly Socket[]): Socket {
  const other = sockets.find((candidate) => candidate.id === RIDGE_FACE_IDS[socket.id]);
  if (!other?.ownerPartId || socket.continuation) return socket;
  const upSlope = upSlopeOf(socket.frame);
  const otherNormal = unit(other.frame.normal);
  const v = dot3(otherNormal, subtract3(other.frame.origin, socket.frame.origin)) / dot3(otherNormal, upSlope);
  const ridge = add3(socket.frame.origin, scale3(upSlope, v));
  const ridgeOnOther = dot3(subtract3(ridge, other.frame.origin), upSlopeOf(other.frame));
  const otherTop = Math.max(...other.bounds.map((point) => point.y));
  return {
    ...socket,
    continuation: {
      ownerPartId: other.ownerPartId,
      v,
      bendRadians: pitchOfNormal(socket.frame.normal) + pitchOfNormal(other.frame.normal),
      startDistance: ridgeOnOther - otherTop,
    },
  };
}

/** Uppför ytan, vinkelrätt mot u, med längden 1. */
function upSlopeOf(frame: Frame3): Vec3 {
  return unit(cross3(frame.u, frame.normal));
}

function unit(vector: Vec3): Vec3 {
  return scale3(vector, 1 / length3(vector));
}

function scale3(vector: Vec3, factor: number): Vec3 {
  return vec3(vector.x * factor, vector.y * factor, vector.z * factor);
}

function add3(a: Vec3, b: Vec3): Vec3 {
  return vec3(a.x + b.x, a.y + b.y, a.z + b.z);
}

/**
 * Väggen under takfoten på de takfall som går ner till väggarna, så att en
 * skorsten som flyttas ut förbi takfoten kan stå mot väggen i stället. Ett
 * övre takfall på ett mansardtak har ingen vägg under sig.
 */
function wallBelowPartIds(instance: Instance, draft: PartDraft, facing: WallSide | undefined): string[] | undefined {
  return facing && draft.labelKey !== 'part.roofUpper' ? [`${instance.id}/${facing.id}`] : undefined;
}

/** Takfallets kopplingspunkt; namnet sätts av `numberFaces`. */
function roofFaceSocket(instance: Instance, draft: PartDraft, thickness: number, sides: readonly WallSide[]): Omit<Socket, 'labelKey'> {
  const facing = findFacingWall(draft, sides);
  const wallBelow = wallBelowPartIds(instance, draft, facing);
  const bounds = boundsOf(draft.outline);
  const middle = (bounds.minX + bounds.maxX) / 2;
  const at = (x: number, y: number, z: number) => transformPoint(draft.transform, vec3(x, y, z));
  const origin = at(middle, bounds.minY, thickness);
  const along = subtract3(at(middle + 1, bounds.minY, thickness), origin);
  const normal = subtract3(at(middle, bounds.minY, thickness + 1), origin);
  const frame = { origin, u: vec3(-along.x, -along.y, -along.z), normal };
  return {
    id: draft.id,
    kind: ROOF_SURFACE,
    frame,
    bounds: draft.outline.map((point) => vec2(middle - point.x, point.y - bounds.minY)),
    ownerPartId: `${instance.id}/${draft.id}`,
    paramGroupKey: ROOF_GROUP_KEY,
    alternativePartIds: wallBelow,
    supportEdgeV: wallBelow && facing ? measureWallEdgeV(frame, facing) : undefined,
  };
}

/**
 * Hur långt uppför takfallet, från takfoten, ovansidan ligger rakt ovanför
 * väggens utsida, så att en takkupa kan stå i liv med väggen. Det är
 * takutsprånget mätt längs lutningen, men räknat ur takfallets läge så att det
 * stämmer för alla taktyper och även när takfoten slutar ovanpå väggen.
 */
function measureWallEdgeV(frame: Frame3, facing: WallSide): number {
  const { outward } = uprightDirections(facing);
  const upSlope = cross3(frame.u, frame.normal);
  const outside = dot3(subtract3(frame.origin, vec3(facing.outerStart.x, 0, facing.outerStart.y)), outward);
  const inwardPerV = -dot3(upSlope, outward) / length3(upSlope);
  return outside / inwardPerV;
}

/**
 * Takfallen numreras som väggarna (ägarens val): Sida 1, Sida 2 …
 * i ordning efter väggen de lutar ner mot, runt huset från framgaveln. På
 * ett mansardtak kommer det nedre före det övre, och ett takfall som lutar
 * mot värden på en tillbyggnad kommer sist.
 */
function numberFaces(faces: readonly PartDraft[], sides: readonly WallSide[]): string[] {
  const orderOf = (draft: PartDraft) => {
    const facing = findFacingWall(draft, sides);
    const wallOrder = facing ? wallNumberOf(facing.id, sides) : TOWARD_HOST_ORDER;
    return wallOrder * 2 + (draft.labelKey === 'part.roofUpper' ? 1 : 0);
  };
  const ranked = faces.map((draft, index) => ({ index, order: orderOf(draft) })).sort((a, b) => a.order - b.order || a.index - b.index);
  const labelKeys: string[] = [];
  ranked.forEach((entry, rank) => {
    labelKeys[entry.index] = `${FACE_LABEL_BASE}${rank + 1}`;
  });
  return labelKeys;
}

/** Väggen som takfallet lutar ner mot, om det lutar tydligt mot någon. */
export function findFacingWall(draft: PartDraft, sides: readonly WallSide[]): WallSide | undefined {
  const origin = transformPoint(draft.transform, vec3(0, 0, 0));
  const upHill = subtract3(transformPoint(draft.transform, vec3(0, 1, 0)), origin);
  const downhill = normalizePlan(vec3(-upHill.x, 0, -upHill.z));
  const facing = sides
    .map((side) => ({ side, cosine: downhillCosine(side, downhill) }))
    .reduce<{ side?: WallSide; cosine: number }>((best, entry) => (entry.cosine > best.cosine ? entry : best), { cosine: FACING_WALL_MIN_COSINE });
  return facing.side;
}

function downhillCosine(side: WallSide, downhill: Vec3): number {
  const { outward } = uprightDirections(side);
  return outward.x * downhill.x + outward.z * downhill.z;
}

function normalizePlan(vector: Vec3): Vec3 {
  const length = Math.hypot(vector.x, vector.z);
  return length > 0 ? vec3(vector.x / length, 0, vector.z / length) : vector;
}
