import type { ShapeWithHoles } from '../../../core/geometry/clipping';
import { addRegion, overlapArea } from '../../../core/geometry/clipping';
import type { Matrix4 } from '../../../core/geometry/matrix';
import { boundsOf } from '../../../core/geometry/polygon';
import { invertRigidMatrix, transformPoint } from '../../../core/geometry/matrix';
import type { Vec2, Vec3 } from '../../../core/geometry/vector';
import { cross3, dot3, length3, subtract3, vec2, vec3 } from '../../../core/geometry/vector';
import type { Socket } from '../../../core/model/objectType';
import type { Part } from '../../../core/model/part';
import { isPieceOf } from '../../../core/model/part';
import type { InteractionConflict, InteractionResolver } from '../../../core/pipeline/interaction';
import { isOverRidge, pitchOfNormal } from '../objects/roofMount';
import type { WorldHalfSpace } from '../../../core/pipeline/partRegions';
import { regionOnPart, regionThroughPart, removeRegionsFromPart } from '../../../core/pipeline/partRegions';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';
import { DORMER_TYPE_ID } from '../objects/dormer/dormer';
import type { DormerParams } from '../objects/dormer/dormerParams';
import type { DormerHalfSpace } from '../objects/dormer/dormerShape';
import { describeDormer, dormerBody, meetingDistance } from '../objects/dormer/dormerShape';
import { DORMER_FRONT_ID } from '../objects/dormer/dormerSockets';
import { BRIDGE_OVERLAP_MM, flushBridge, isFlushWithWall, wallBelowId } from '../objects/dormer/flushDormer';
import { SECTION_TYPE_ID } from '../objects/section';
import { ROOF_SURFACE } from '../socketKinds';
import { isTrimmedAwayFrom } from './trimmedAway';
import { beyondHost, describeHostRoof, hostWallPlan, isUpright, roofRegions } from './valleys';

/** Ett annat tak som tar mindre än så av kupans kropp räknas som att det bara nuddar den. */
const CONFLICT_AREA_MM2 = 1;

/**
 * Takkupor (SPEC.md avsnitt 8): kupans väggar kapas där de går ner i husets
 * takfall, så att de står på takytan, och kupans tak, som är förlängt in över
 * huset, klipps i vinkelrännor där det möter husets tak, som för en
 * tillbyggnad. Husets tak förblir helt, bortsett från hålet under kupan.
 */
export const dormerResolver: InteractionResolver = {
  id: 'gb.dormers',
  affectsSurfaces: false,
  resolve: (placed, parts) =>
    placed.reduce<Part[]>(
      (current, entry) => {
        const host = findHost(placed, entry);
        const socket = entry.socket;
        if (!host || !socket) return current;
        const slabs = describeHostRoof(host);
        const walls = hostWallPlan(host);
        const outward = horizontalOutward(socket.frame.normal);
        const belowRoofTop = (depth: number): WorldHalfSpace[] => [
          { normal: socket.frame.normal, offset: dot3(socket.frame.normal, socket.frame.origin), depth },
          ...belowContinuation(socket).map((space) => ({ ...space, depth })),
        ];
        const reachOutward = (points: Vec3[]) => Math.max(...points.map((point) => dot3(point, outward)));
        const trimmed = current.flatMap((part) => {
          if (part.sourceInstanceId !== entry.instance.id) return [part];
          // Väggarna kapas längs utsidan, så att de står på takytan där de syns.
          const regions = isUpright(part)
            ? [regionOnPart(part, belowRoofTop(part.thickness))]
            : [...roofRegions(part, slabs, { walls, outward }), beyondHost(part, walls, outward)];
          const clipped = removeRegionsFromPart(part, regions, reachOutward);
          return clipped ? [clipped] : [];
        });
        return mergeFrontIntoWall(entry, trimmed);
      },
      [...parts],
    ),
  listConflicts: (placed) => placed.flatMap((entry) => findRoofConflicts(placed, entry)),
};

/**
 * En kupa i liv med väggen (`flushDormer.ts`): framväggen och bryggan ner
 * till väggens överkant slås ihop med väggen till en bit, med framväggens
 * fönsterhål. Når bryggan inte väggen står framväggen kvar för sig, och regeln om väggen under kupan säger till.
 */
function mergeFrontIntoWall(entry: PlacedInstance, parts: Part[]): Part[] {
  const params = entry.params as DormerParams;
  const wallId = wallBelowId(entry.context);
  const front = parts.find((part) => part.id === `${entry.instance.id}/${DORMER_FRONT_ID}`);
  if (!wallId || !front || !isFlushWithWall(params, entry.context)) return parts;
  const bridge = flushBridge(params, describeDormer(params, entry.context, false)).map((point) => transformPoint(entry.matrix, point));
  const wall = parts.find((part) => isPieceOf(part, wallId) && overlapArea(onPart(part, bridge), part.outline) > 0);
  if (!wall) return parts;
  const toWall = invertRigidMatrix(wall.transform);
  const frontToWall = (points: readonly Vec2[]) => points.map((point) => flatten(toWall, transformPoint(front.transform, vec3(point.x, point.y, 0))));
  const frontOutline = frontToWall(front.outline);
  const frontBounds = boundsOf(frontOutline);
  // Framväggens nederkant ligger på bryggans överkant; en remsa över skarven gör dem till en bit.
  const seam = [
    vec2(frontBounds.minX, frontBounds.minY - BRIDGE_OVERLAP_MM),
    vec2(frontBounds.maxX, frontBounds.minY - BRIDGE_OVERLAP_MM),
    vec2(frontBounds.maxX, frontBounds.minY + BRIDGE_OVERLAP_MM),
    vec2(frontBounds.minX, frontBounds.minY + BRIDGE_OVERLAP_MM),
  ];
  // Bryggan når in i väggen och remsan in i bryggan, så att varje steg ger en bit.
  const start: ShapeWithHoles = { outline: [...wall.outline], holes: wall.holes.map((hole) => [...hole]) };
  const merged = [onPart(wall, bridge), seam, frontOutline].reduce((shape, region) => addRegion(shape, region), start);
  const joined: Part = {
    ...wall,
    outline: merged.outline,
    holes: [...merged.holes, ...front.holes.map(frontToWall)],
    mergedPartIds: [...(wall.mergedPartIds ?? []), front.id],
    mergedRegions: { ...wall.mergedRegions, [front.id]: [frontOutline] },
  };
  return parts.flatMap((part) => (part === front ? [] : part === wall ? [joined] : [part]));
}

/** En punkt i världen i delens plan, i delens egna koordinater. */
function flatten(toPart: Matrix4, point: Vec3): Vec2 {
  const local = transformPoint(toPart, point);
  return vec2(local.x, local.y);
}

function onPart(part: Part, points: readonly Vec3[]): Vec2[] {
  const toPart = invertRigidMatrix(part.transform);
  return points.map((point) => flatten(toPart, point));
}

/** Sektionen som kupan står på. */
function findHost(placed: readonly PlacedInstance[], entry: PlacedInstance): PlacedInstance | undefined {
  if (entry.instance.type !== DORMER_TYPE_ID || entry.socket?.kind !== ROOF_SURFACE) return undefined;
  const host = placed.find((candidate) => candidate.instance.id === entry.parentId);
  return host?.instance.type === SECTION_TYPE_ID ? host : undefined;
}

/**
 * Under takfallet bortom brytlinjen, när kupan står på ett takfall som
 * fortsätter i ett flackare (`Socket.continuation`). Takytan böjer då nedåt,
 * så det som ligger under båda takfallen är under takytan.
 */
function belowContinuation(socket: Socket): Pick<WorldHalfSpace, 'normal' | 'offset'>[] {
  const continuation = socket.continuation;
  if (!continuation || continuation.bendRadians <= 0 || isOverRidge(continuation, pitchOfNormal(socket.frame.normal))) return [];
  const normal = scale(socket.frame.normal, 1 / length3(socket.frame.normal));
  const upSlope = cross3(socket.frame.u, normal);
  const upSlopeUnit = scale(upSlope, 1 / length3(upSlope));
  const bend = continuation.bendRadians;
  const bentNormal = add(scale(normal, Math.cos(bend)), scale(upSlopeUnit, Math.sin(bend)));
  const onBreak = add(socket.frame.origin, scale(upSlopeUnit, continuation.v));
  return [{ normal: bentNormal, offset: dot3(bentNormal, onBreak) }];
}

function scale(vector: Vec3, factor: number): Vec3 {
  return vec3(vector.x * factor, vector.y * factor, vector.z * factor);
}

function add(a: Vec3, b: Vec3): Vec3 {
  return vec3(a.x + b.x, a.y + b.y, a.z + b.z);
}

/** Vågrätt ut från huset, ner mot takfoten. */
function horizontalOutward(normal: Vec3): Vec3 {
  const length = Math.hypot(normal.x, normal.z);
  return length > 0 ? vec3(normal.x / length, 0, normal.z / length) : vec3(0, 0, 1);
}

/**
 * Kupan krockar med ett annat objekts delar som går in i dess kropp, t.ex. en
 * tillbyggnads tak som ligger ovanpå samma takfall eller en annan kupas tak.
 * Husets egna delar räknas inte: kupan står på dem med flit. Inte heller
 * kupans eget fönster, vars luckor ligger mot framväggens utsida.
 */
function findRoofConflicts(placed: readonly PlacedInstance[], entry: PlacedInstance): InteractionConflict[] {
  if (!findHost(placed, entry)) return [];
  const shape = describeDormer(entry.params as DormerParams, entry.context, false);
  // Ett pulpettak som lutar lika brant som husets tak eller brantare möter det aldrig.
  if (!Number.isFinite(meetingDistance(shape, 0, true))) return [{ instanceId: entry.instance.id, messageKey: 'rule.dormerRoofTooSteep' }];
  const body = dormerBody(entry.params as DormerParams, shape).map((space) => toWorld(entry, space));
  const others = placed
    .filter((other) => other !== entry && other.instance.id !== entry.parentId && other.parentId !== entry.instance.id)
    .flatMap((other) => other.parts.filter((part) => !isTrimmedAwayFrom(entry, other, part)));
  const hits = others.some((part) => {
    const region = regionThroughPart(part, body);
    return region.length >= 3 && overlapArea(region, part.outline) > CONFLICT_AREA_MM2;
  });
  return hits ? [{ instanceId: entry.instance.id, messageKey: 'rule.dormerMeetsRoof' }] : [];
}

function toWorld(entry: PlacedInstance, space: DormerHalfSpace): Pick<WorldHalfSpace, 'normal' | 'offset'> {
  const origin = transformPoint(entry.matrix, vec3(0, 0, 0));
  const normal = subtract3(transformPoint(entry.matrix, space.normal), origin);
  return { normal, offset: space.offset + dot3(normal, origin) };
}
