import type { Matrix4 } from '../../../../core/geometry/matrix';
import { translationMatrix } from '../../../../core/geometry/matrix';
import type { Mm, Vec2, Vec3 } from '../../../../core/geometry/vector';
import { vec2, vec3 } from '../../../../core/geometry/vector';
import { clipByHalfPlane } from '../../../../core/geometry/halfPlane';
import type { BuildContext } from '../../../../core/model/objectType';
import type { RoofContext } from '../roof/roofLayout';
import type { SectionParams } from '../sectionParams';
import { sectionParams } from '../sectionParams';
import { isOverRidge, measureHostPitch, uprightOnRoofMatrix } from '../roofMount';
import { wallSupport } from '../sectionWalls';
import type { DormerParams } from './dormerParams';
import { CLEARANCE_MM } from '../clearance';
import { mountedEaveDistance } from './flushDormer';

/**
 * Väggarna börjar så här långt under takets ovansida och kapas sedan mot den
 * (`interactions/dormers.ts`), så att de går ner till taket hela vägen.
 */
export const WALL_DROP_MM = 1;
/** Sidoväggarna räknas så här mycket längre in än där de möter taket, innan de kapas. */
const DEPTH_MARGIN_MM = 2;
/** Djupet i utkastet som takets plan räknas ur; vilket som helst går. */
const PROVISIONAL_DEPTH_MM = 100;
/** Längre än något takfall. Ett tak som aldrig möter husets tak räknas så långt. */
const MAX_REACH_MM = 1000;
/** Kupans tak måste närma sig husets takyta minst så här mycket per mm uppför den för att mötas. */
const MIN_CLOSING = 1e-3;
/** Så mycket av husets takfall som står kvar innanför kupans väggar runt hålet, som för en tillbyggnad. */
export const DORMER_HOLE_INSET_MM = CLEARANCE_MM;
/** Så mycket helt tak som behövs runt kupan, mot takets kanter, nocken och andra kupor (som för fönster, `CLEARANCE_MM`). */
export const DORMER_MARGIN_MM = CLEARANCE_MM;

const SECTION_DEFAULTS = sectionParams.parse({});

/**
 * Takkupan byggs som en liten tillbyggnad med sadel-, pulpet- eller mansardtak, men står på ett
 * takfall i stället för mot en vägg. Kupans egna koordinater: x längs taket
 * (åt höger sett utifrån), y uppåt och z vågrätt utåt, ner mot takfoten.
 * Origo ligger mitt på framväggens utsida, på husets takyta.
 *
 * Husets takyta går genom origo och stiger inåt (−z) med husets lutning.
 * Väggarna och taket räknas med sektionens kod, i en sektion vars golv ligger
 * strax under takytan och vars bakre ände går in under husets tak.
 */
export interface DormerShape {
  /** Sektionen som kupans väggar och tak räknas i. */
  section: SectionParams;
  /** Från sektionens koordinater till kupans. */
  sectionToDormer: Matrix4;
  roofContext: RoofContext;
  /** Husets taklutning i radianer, där kupan står. */
  hostPitch: number;
  /** Husets takyta under kupan, även bortom en brytlinje. */
  surface: HostSurface;
}

/**
 * Husets takyta längs lutningen från framväggens utsida (s = 0). Över en
 * brytlinje, t.ex. på ett mansardtak, fortsätter den i ett annat takfall med
 * en annan lutning (`Socket.continuation`). Utan brytlinje är avstånden oändliga.
 */
export interface HostSurface {
  /** Där takfallen möts, längs lutningen. */
  breakDistance: Mm;
  /** Lutningen bortom brytlinjen, i radianer. */
  upperPitch: number;
  /** Där takfallets egen del slutar under brytlinjen. */
  lowerEnd: Mm;
  /** Där nästa takfalls del börjar ovanför brytlinjen, längs takytan. */
  upperStart: Mm;
  /** Delen bortom brytlinjen. */
  upperPartId?: string;
}

/** Takytan under kupan när kopplingspunkten fortsätter över en brytlinje. */
function describeHostSurface(params: DormerParams, context: BuildContext, hostPitch: number): HostSurface {
  const socket = context.socket;
  const continuation = socket?.continuation;
  // Kupan går över en brytlinje men inte över nocken.
  if (!socket || !continuation || continuation.bendRadians <= 0 || isOverRidge(continuation, hostPitch)) {
    return { breakDistance: Number.POSITIVE_INFINITY, upperPitch: hostPitch, lowerEnd: Number.POSITIVE_INFINITY, upperStart: Number.POSITIVE_INFINITY };
  }
  const eaveDistance = mountedEaveDistance(params, context);
  const breakDistance = continuation.v - eaveDistance;
  return {
    breakDistance,
    upperPitch: hostPitch - continuation.bendRadians,
    lowerEnd: Math.max(...socket.bounds.map((point) => point.y)) - eaveDistance,
    upperStart: breakDistance + Math.max(0, continuation.startDistance),
    upperPartId: continuation.ownerPartId,
  };
}

export function describeDormer(params: DormerParams, context: BuildContext, reachesIntoHost: boolean): DormerShape {
  const hostPitch = measureHostPitch(context);
  const surface = describeHostSurface(params, context, hostPitch);
  const thickness = context.thickness;
  const roofContext: RoofContext = { thickness, isExtension: true, reachesIntoHost };
  // Takets plan i kupans koordinater beror inte på djupet, så djupet kan räknas ur ett första utkast.
  const host = { hostPitch, surface };
  const draft = shapeWithDepth(params, host, roofContext, PROVISIONAL_DEPTH_MM);
  const reach = Math.min(MAX_REACH_MM, meetingDistance(draft, params.width / 2, false));
  return shapeWithDepth(params, host, roofContext, -pointOnHostRoof(draft, 0, reach).z + 2 * thickness + DEPTH_MARGIN_MM);
}

function shapeWithDepth(params: DormerParams, host: Pick<DormerShape, 'hostPitch' | 'surface'>, roofContext: RoofContext, depth: Mm): DormerShape {
  const section: SectionParams = {
    ...SECTION_DEFAULTS,
    width: params.width,
    depth,
    wallHeight: params.wallHeight + WALL_DROP_MM,
    roof: params.roof,
    isRoofTurned: false,
    roofPitch: params.roofPitch,
    mansardLowerPitch: params.mansardLowerPitch,
    mansardBreakHeight: params.mansardBreakHeight,
    eaveOverhang: params.eaveOverhang,
    gableOverhang: params.gableOverhang,
  };
  return { section, sectionToDormer: translationMatrix(vec3(0, -WALL_DROP_MM, -depth / 2)), roofContext, ...host };
}

/** Kupan står upprätt på det lutande takfallet, med origo `eaveDistance` uppför takfallet från takfoten, eller rakt ovanför väggens utsida (`flushDormer.ts`). */
export function dormerMountMatrix(params: DormerParams, context: BuildContext): Matrix4 {
  return uprightOnRoofMatrix(mountedEaveDistance(params, context), context);
}

/** En punkt på husets takyta, `alongSlope` uppför den från framväggens utsida, även bortom en brytlinje. */
export function pointOnHostRoof(shape: DormerShape, x: Mm, alongSlope: Mm): Vec3 {
  const { breakDistance, upperPitch } = shape.surface;
  if (alongSlope <= breakDistance) return vec3(x, alongSlope * Math.sin(shape.hostPitch), -alongSlope * Math.cos(shape.hostPitch));
  const beyond = alongSlope - breakDistance;
  const atBreak = pointOnHostRoof(shape, x, breakDistance);
  return vec3(x, atBreak.y + beyond * Math.sin(upperPitch), atBreak.z - beyond * Math.cos(upperPitch));
}

/** Ett takplan i kupans koordinater: y = slopeX · x + slopeZ · z + height. */
interface DormerPlane {
  slopeX: number;
  slopeZ: number;
  height: Mm;
}

/** Planen som kupans tak vilar på, undersidan eller ovansidan, i kupans koordinater. */
export function dormerRoofPlanes(shape: DormerShape, isTop: boolean): DormerPlane[] {
  const depth = shape.section.depth;
  return wallSupport(shape.section, shape.roofContext).map((plane) => ({
    slopeX: plane.slopeX,
    slopeZ: plane.slopeZ,
    // Sektionens z är kupans z + djup/2 och golvet ligger `WALL_DROP_MM` under kupans origo.
    height: plane.slopeZ * (depth / 2) + plane.height - WALL_DROP_MM + (isTop ? shape.roofContext.thickness * Math.hypot(1, plane.slopeX, plane.slopeZ) : 0),
  }));
}

/**
 * Hur långt uppför husets takyta, från framväggens utsida, kupans tak möter
 * den vid x: undersidan, eller ovansidan med `isTop`. Ett takplan som stiger
 * lika brant som husets tak eller brantare möter det aldrig (oändligt långt).
 */
export function meetingDistance(shape: DormerShape, x: Mm, isTop: boolean): Mm {
  const { breakDistance, upperPitch } = shape.surface;
  // På takytan är punkten (x, s · sin, −s · cos); planet når den där s · sin = slopeX · x − slopeZ · s · cos + höjd.
  const distances = dormerRoofPlanes(shape, isTop).map((plane) => {
    const heightAtFront = plane.slopeX * x + plane.height;
    const closing = closingRate(shape.hostPitch, plane);
    // Hur högt planet ligger över takytan vid brytlinjen; ligger det över fortsätter det mot nästa takfall.
    const aboveAtBreak = Number.isFinite(breakDistance) ? heightAtFront - breakDistance * closing : Number.NEGATIVE_INFINITY;
    if (aboveAtBreak <= 0) return closing > MIN_CLOSING ? heightAtFront / closing : Number.POSITIVE_INFINITY;
    const upperClosing = closingRate(upperPitch, plane);
    return upperClosing > MIN_CLOSING ? breakDistance + aboveAtBreak / upperClosing : Number.POSITIVE_INFINITY;
  });
  return Math.min(...distances);
}

/** Hur mycket takytan med lutningen `pitch` närmar sig planet per mm uppför den. */
function closingRate(pitch: number, plane: DormerPlane): number {
  return Math.sin(pitch) + plane.slopeZ * Math.cos(pitch);
}

/** Som `meetingDistance`, men aldrig längre än `MAX_REACH_MM`, så att ytorna går att rita. */
function reachAt(shape: DormerShape, x: Mm, isTop: boolean): Mm {
  return Math.min(MAX_REACH_MM, meetingDistance(shape, x, isTop));
}

/** Så många steg över kupans bredd mäts kupans tak mot husets tak, så att även ett mansardtaks brytpunkter kommer med. */
const ACROSS_SAMPLE_STEPS = 8;

/** Lägen över bredden från höger (`half`) till vänster (−`half`). */
function sampleAcross(half: Mm): Mm[] {
  return Array.from({ length: ACROSS_SAMPLE_STEPS + 1 }, (_, index) => half - (2 * half * index) / ACROSS_SAMPLE_STEPS);
}

/**
 * Ett område på husets takyta som (x, s): x längs taket och s uppför takytan
 * från framväggens utsida, även bortom en brytlinje. `placeOnHostRoof` lägger det i takfallens plan.
 */
export type RoofRegion = Vec2[];

/**
 * Det kupan tar av husets takfall, på takytan: framväggen, sidorna upp till
 * där taket möter husets tak och bakkanten där kupans tak gör det. Med `margin` blir
 * ytan så mycket större åt alla håll.
 */
export function dormerFootprintOnRoof(params: DormerParams, shape: DormerShape, margin: Mm, frontMargin: Mm = margin): RoofRegion {
  const half = params.width / 2;
  const back = sampleAcross(half).map((x) => vec2(x + Math.sign(x) * (Math.abs(x) === half ? margin : 0), reachAt(shape, x, true) + margin));
  return [vec2(-half - margin, -frontMargin), vec2(half + margin, -frontMargin), ...back];
}

/**
 * Hålet i husets takfall: innanför kupans väggar och under dess tak, men
 * `DORMER_HOLE_INSET_MM` mindre, så att kupan har en kant att stå på. Tomt
 * när kupan är för liten för ett hål.
 */
export function dormerHoleOnRoof(params: DormerParams, shape: DormerShape): RoofRegion {
  const thickness = shape.roofContext.thickness;
  const half = params.width / 2 - thickness - DORMER_HOLE_INSET_MM;
  const front = thickness / Math.cos(shape.hostPitch) + DORMER_HOLE_INSET_MM;
  const backAt = (x: Mm) => reachAt(shape, x, false) - DORMER_HOLE_INSET_MM;
  if (half <= 0 || backAt(half) <= front) return [];
  return [vec2(-half, front), vec2(half, front), ...sampleAcross(half).map((x) => vec2(x, backAt(x)))];
}

/**
 * Urtaget i husets takfall när kupan står i liv med väggen under: hela
 * kupans bredd från takfoten in till framväggens insida, där framväggen går
 * ner genom takfallet till väggen, och sedan hålet under kupan.
 */
export function dormerNotchOnRoof(params: DormerParams, shape: DormerShape): RoofRegion {
  const half = params.width / 2;
  const behindFront = shape.roofContext.thickness / Math.cos(shape.hostPitch);
  // Hålets punkter efter de två främre: bakkanten från höger till vänster.
  const [, frontRight, ...back] = dormerHoleOnRoof(params, shape);
  const hole = frontRight ? [vec2(frontRight.x, behindFront), ...back, vec2(-frontRight.x, behindFront)] : [];
  return [vec2(-half, -MAX_REACH_MM), vec2(half, -MAX_REACH_MM), vec2(half, behindFront), ...hole, vec2(-half, behindFront)];
}

/** Ett område på takfallet under kupan och på takfallet bortom brytlinjen, i kupans koordinater. Tomt där det inte når. */
export interface PlacedRoofRegion {
  lower: Vec3[];
  upper: Vec3[];
}

/**
 * Lägger ett område på takytan i takfallens plan. Ett hål delas vid
 * brytlinjen; en yta som ska ligga på hel del (`isOnParts`) räknas bara där
 * takfallen har delar, så att skåran mellan dem vid brytlinjen inte räknas.
 */
export function placeOnHostRoof(shape: DormerShape, region: RoofRegion, isOnParts: boolean): PlacedRoofRegion {
  const { breakDistance, lowerEnd, upperStart } = shape.surface;
  const toRoof = (points: Vec2[]) => (points.length >= 3 ? points.map((point) => pointOnHostRoof(shape, point.x, point.y)) : []);
  if (!Number.isFinite(breakDistance)) return { lower: toRoof(region), upper: [] };
  const lowerLimit = isOnParts ? lowerEnd : breakDistance;
  const upperLimit = isOnParts ? upperStart : breakDistance;
  return {
    lower: toRoof(clipByHalfPlane(region, { normal: vec2(0, 1), offset: lowerLimit })),
    upper: toRoof(clipByHalfPlane(region, { normal: vec2(0, -1), offset: -upperLimit })),
  };
}

/** Ett halvrum `normal · p ≤ offset` i kupans koordinater. */
export interface DormerHalfSpace {
  normal: Vec3;
  offset: number;
}

/**
 * Kupans kropp: ovanför husets takyta, under kupans takovansida och inom
 * takutsprången. Ett annat tak som går in i den krockar med kupan.
 */
export function dormerBody(params: DormerParams, shape: DormerShape): DormerHalfSpace[] {
  const thickness = shape.roofContext.thickness;
  // Sadel- och mansardtaket har takfotens utsprång på sidorna och pulpettaket fram; det största räcker för alla.
  const overhang = Math.max(params.eaveOverhang, params.gableOverhang) + thickness;
  const half = params.width / 2 + overhang;
  const front = overhang;
  const [cos, sin] = [Math.cos(shape.hostPitch), Math.sin(shape.hostPitch)];
  const underRoofTop = dormerRoofPlanes(shape, true).map((plane) => ({ normal: vec3(-plane.slopeX, 1, -plane.slopeZ), offset: plane.height }));
  return [
    { normal: vec3(0, -cos, -sin), offset: 0 },
    { normal: vec3(1, 0, 0), offset: half },
    { normal: vec3(-1, 0, 0), offset: half },
    { normal: vec3(0, 0, 1), offset: front },
    ...underRoofTop,
  ];
}
