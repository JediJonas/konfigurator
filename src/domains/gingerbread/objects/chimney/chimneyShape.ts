import type { Polygon } from '../../../../core/geometry/polygon';
import type { Mm, Vec2, Vec3 } from '../../../../core/geometry/vector';
import { vec2, vec3 } from '../../../../core/geometry/vector';
import type { PartDraft } from '../uprightPart';
import { planeMatrix, rectangle } from '../uprightPart';
import type { ChimneyParams } from './chimneyParams';
import { CLEARANCE_MM } from '../clearance';
import type { RoofUnderChimney } from './chimneyRoof';
import { alongRoofAt, pointOnRoof, ridgeDepth, roofHeightAt } from './chimneyRoof';

/** Så mycket helt tak som behövs runt skorstenen, mot takets kanter och andra objekt (som runt fönster, `CLEARANCE_MM`). */
export const CHIMNEY_MARGIN_MM = CLEARANCE_MM;

const UP = vec3(0, 1, 0);
/** Så mycket får skorstenens mitt gå förbi nocken för avrundning. */
const RIDGE_LIMIT_TOLERANCE_MM = 0.01;
/** En remsa av takytan som är smalare än så räknas inte, så att ingen form blir utan yta. */
const MIN_STRIP_MM = 0.01;

/**
 * Skorstenens egna koordinater är som takkupans: x längs taket (åt höger sett
 * utifrån), y uppåt och z vågrätt utåt, ner mot takfoten. Origo ligger mitt
 * på framsidans utsida, på husets takyta, som stiger inåt (−z) med lutningen
 * och faller igen bortom nocken när skorstenen står över den.
 *
 * Sidorna har nederkanten mot takytan (SPEC.md avsnitt 8), snedskuren eller
 * med en spets vid nocken, och går hela vägen ut, som väggar med sned kant i
 * hörnregeln; fram- och baksidan står mellan dem. Varje sida når ner till
 * takytan vid sin nedre yta, så att det inte blir någon glipa som syns.
 */
export function buildChimneyDrafts(params: ChimneyParams, thickness: Mm, roof: RoofUnderChimney): PartDraft[] {
  const { width, depth } = params;
  const top = chimneyTop(params, roof);
  const between = width - 2 * thickness;
  const backBase = Math.min(roofHeightAt(roof, depth - thickness), roofHeightAt(roof, depth));
  const bottom = sideBottom(params, roof);
  const draft = (id: string, labelKey: string, outline: Polygon, [u, origin]: [Vec3, Vec3]): PartDraft => ({
    id,
    labelKey,
    outline,
    transform: planeMatrix(u, UP, origin),
    buildStep: 0,
    hasInsideAtZero: true,
  });
  return [
    draft('front', 'part.chimneyFront', rectangle(between, top), [vec3(1, 0, 0), vec3(-width / 2 + thickness, 0, -thickness)]),
    draft('back', 'part.chimneyBack', rectangle(between, top - backBase), [vec3(-1, 0, 0), vec3(width / 2 - thickness, backBase, -depth + thickness)]),
    draft('side-right', 'part.chimneySide', [...bottom, vec2(depth, top), vec2(0, top)], [vec3(0, 0, -1), vec3(width / 2 - thickness, 0, 0)]),
    draft(
      'side-left',
      'part.chimneySide',
      [...bottom.map((point) => vec2(depth - point.x, point.y)).reverse(), vec2(depth, top), vec2(0, top)],
      [vec3(0, 0, 1), vec3(-width / 2 + thickness, 0, -depth)],
    ),
  ];
}

/** Sidans nederkant mot takytan, från framsidan in till baksidan, med en spets där den går över nocken. */
function sideBottom(params: ChimneyParams, roof: RoofUnderChimney): Vec2[] {
  const ridge = ridgeDepth(roof);
  const atRidge = ridge > 0 && ridge < params.depth ? [vec2(ridge, roofHeightAt(roof, ridge))] : [];
  return [vec2(0, 0), ...atRidge, vec2(params.depth, roofHeightAt(roof, params.depth))];
}

/**
 * Skorstenens överkant över framsidans fot: höjden över taket där det är
 * högst under skorstenen, på baksidan eller vid nocken när den står över den.
 */
export function chimneyTop(params: ChimneyParams, roof: RoofUnderChimney): Mm {
  return params.height + roofHeightAt(roof, Math.min(params.depth, ridgeDepth(roof)));
}

/** Sant när skorstenen går längre över nocken än till mitten (ägarens val: som längst halvvägs). */
export function isPastRidgeLimit(params: ChimneyParams, roof: RoofUnderChimney): boolean {
  return ridgeDepth(roof) < params.depth / 2 - RIDGE_LIMIT_TOLERANCE_MM;
}

/** Det skorstenen tar av takfallet och av takfallet på andra sidan nocken, på takytan. Tomt där den inte når. */
export interface ChimneyFootprint {
  near: Vec3[];
  far: Vec3[];
}

/**
 * Det skorstenen tar av takytan. Med `margin` blir ytan så mycket större åt
 * alla håll. Över nocken delas den: takfallets del slutar vid nocken och andra
 * sidans börjar där dess del börjar, så att skåran mellan dem inte räknas.
 */
export function chimneyFootprintOnRoof(params: ChimneyParams, roof: RoofUnderChimney, margin: Mm): ChimneyFootprint {
  const half = params.width / 2 + margin;
  const back = alongRoofAt(roof, params.depth) + margin;
  const strip = (from: Mm, to: Mm) =>
    to - from > MIN_STRIP_MM ? [pointOnRoof(roof, -half, from), pointOnRoof(roof, half, from), pointOnRoof(roof, half, to), pointOnRoof(roof, -half, to)] : [];
  return { near: strip(-margin, Math.min(back, roof.nearEnd)), far: strip(Math.max(-margin, roof.farStart), back) };
}

/** Ett halvrum `normal · p ≤ offset` i skorstenens koordinater. */
export interface ChimneyHalfSpace {
  normal: Vec3;
  offset: number;
}

/**
 * Skorstenens kropp, ovanför husets takyta, under överkanten och innanför
 * sidorna, som en eller två konvexa delar: den på takfallet och den bortom
 * nocken. Ett annat objekt som går in i den krockar med skorstenen.
 */
export function chimneyBodies(params: ChimneyParams, roof: RoofUnderChimney): ChimneyHalfSpace[][] {
  const [cos, sin] = [Math.cos(roof.pitch), Math.sin(roof.pitch)];
  const ridge = ridgeDepth(roof);
  const top = chimneyTop(params, roof);
  const around = [
    { normal: vec3(1, 0, 0), offset: params.width / 2 },
    { normal: vec3(-1, 0, 0), offset: params.width / 2 },
    { normal: vec3(0, 1, 0), offset: top },
  ];
  const near = [
    ...around,
    { normal: vec3(0, -cos, -sin), offset: 0 },
    { normal: vec3(0, 0, 1), offset: 0 },
    { normal: vec3(0, 0, -1), offset: Math.min(params.depth, ridge) },
  ];
  if (ridge >= params.depth) return [near];
  const [farCos, farSin] = [Math.cos(roof.farPitch), Math.sin(roof.farPitch)];
  const far = [
    ...around,
    { normal: vec3(0, -farCos, farSin), offset: -(roofHeightAt(roof, ridge) * farCos + ridge * farSin) },
    { normal: vec3(0, 0, 1), offset: -ridge },
    { normal: vec3(0, 0, -1), offset: params.depth },
  ];
  return [near, far];
}
