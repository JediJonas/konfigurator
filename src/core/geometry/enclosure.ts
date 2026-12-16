import type { Part } from '../model/part';
import { isPointInPolygon } from './hull';
import type { Polygon } from './polygon';
import { invertRigidMatrix, transformPoint } from './matrix';
import type { Matrix4 } from './matrix';
import type { Mm, Vec2, Vec3 } from './vector';

/** Så långt en stråle prövas; längre än något objekt. */
const RAY_LENGTH_MM = 100_000;
/** Strålen börjar så här långt från punkten och snuddar inte delen den börjar på. */
const RAY_START_MM = 1;
/** En stråle som bara snuddar en dels yta räknas inte som träff. */
const GRAZE_TOLERANCE_MM = 0.05;
/**
 * Marginal runt lådan kring en del. Strålen räknas som träff även så här nära
 * utanför konturen (`isInsideOrOnEdge`), så lådan får inte vara snävare än det.
 */
const BOX_MARGIN_MM = 2 * GRAZE_TOLERANCE_MM;

const AXES = ['x', 'y', 'z'] as const;

/** Riktningarna som prövas: längs världens axlar, utom rakt ner där fatet alltid stänger. */
const DIRECTIONS: readonly Vec3[] = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
];

const DIAGONAL_SHARE = Math.SQRT1_2;
/**
 * Snett uppåt åt fyra håll. Prövas bara när strålarna längs axlarna träffar,
 * eftersom ett tak som skjuter ut över en öppen låda annars stänger den, t.ex.
 * takutsprånget över en takterrass med räcke framför en gavel: fönstret och
 * räckets överkant där ser ut att vara inne i huset fast de syns snett uppifrån.
 */
const UPWARD_DIAGONALS: readonly Vec3[] = [
  { x: DIAGONAL_SHARE, y: DIAGONAL_SHARE, z: 0 },
  { x: -DIAGONAL_SHARE, y: DIAGONAL_SHARE, z: 0 },
  { x: 0, y: DIAGONAL_SHARE, z: DIAGONAL_SHARE },
  { x: 0, y: DIAGONAL_SHARE, z: -DIAGONAL_SHARE },
];

export interface EnclosurePart {
  part: Part;
  toLocal: Matrix4;
  /** Hörnen på lådan runt delen i världen. */
  min: Vec3;
  max: Vec3;
}

export function prepareEnclosureParts(parts: readonly Part[]): EnclosurePart[] {
  return parts.map((part) => ({ part, toLocal: invertRigidMatrix(part.transform), ...measureWorldBox(part) }));
}

/** Lådan runt delen i världen: konturens hörn på båda sidor om delen. */
export function measureWorldBox(part: Part): { min: Vec3; max: Vec3 } {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const point of part.outline) {
    for (const z of [0, part.thickness]) {
      const corner = transformPoint(part.transform, { x: point.x, y: point.y, z });
      for (const axis of AXES) {
        min[axis] = Math.min(min[axis], corner[axis]);
        max[axis] = Math.max(max[axis], corner[axis]);
      }
    }
  }
  return { min, max };
}

/**
 * Sant när punkten är instängd av delarna: strålar åt alla håll (utom ner,
 * där fatet stänger) och snett uppåt träffar en del. Hålen räknas som fyllda, så att ett
 * fönster eller en dörr inte öppnar huset. Så hittas punkter inuti ett hus,
 * t.ex. takets undersida i nocken, som aldrig syns utifrån.
 */
export function isEnclosed(point: Vec3, parts: readonly EnclosurePart[]): boolean {
  const isHit = (direction: Vec3) => parts.some((prepared) => doesRayHit(point, direction, prepared));
  return DIRECTIONS.every(isHit) && UPWARD_DIAGONALS.every(isHit);
}

/** Sant när strålen från punkten i riktningen går in i delen. */
function doesRayHit(point: Vec3, direction: Vec3, prepared: EnclosurePart): boolean {
  if (!canRayReachBox(point, direction, prepared)) return false;
  const { part, toLocal } = prepared;
  const start = transformPoint(toLocal, add(point, scale(direction, RAY_START_MM)));
  const end = transformPoint(toLocal, add(point, scale(direction, RAY_LENGTH_MM)));
  const span = clipToThickness(start.z, end.z, part.thickness);
  if (!span) return false;
  const from = lerp2(start, end, span[0]);
  const to = lerp2(start, end, span[1]);
  return isSegmentInOutline(from, to, part.outline);
}

/**
 * Falskt när strålen passerar vid sidan av lådan runt
 * delen eller börjar bortom den. Strålarna prövas mot alla delar för många punkter, och de
 * flesta delar ligger inte i strålens väg, så det sparar det mesta av räknandet.
 */
function canRayReachBox(point: Vec3, direction: Vec3, { min, max }: EnclosurePart): boolean {
  return (
    isAxisReachable(point.x, direction.x, min.x, max.x) &&
    isAxisReachable(point.y, direction.y, min.y, max.y) &&
    isAxisReachable(point.z, direction.z, min.z, max.z)
  );
}

/** Sant när strålens läge längs en axel kan nå lådans spann [low, high] på den axeln. */
function isAxisReachable(at: Mm, step: number, low: Mm, high: Mm): boolean {
  // Strålen börjar `RAY_START_MM` längs sin riktning, alltså en del av det längs axeln när den går snett.
  if (step > 0) return high >= at + step * RAY_START_MM - BOX_MARGIN_MM;
  if (step < 0) return low <= at + step * RAY_START_MM + BOX_MARGIN_MM;
  return at >= low - BOX_MARGIN_MM && at <= high + BOX_MARGIN_MM;
}

/** Den del av strålen (0–1) som ligger inne i delens tjocklek, utan ytorna. */
function clipToThickness(startZ: Mm, endZ: Mm, thickness: Mm): [number, number] | undefined {
  const low = GRAZE_TOLERANCE_MM;
  const high = thickness - GRAZE_TOLERANCE_MM;
  const deltaZ = endZ - startZ;
  if (Math.abs(deltaZ) < 1e-9) return startZ > low && startZ < high ? [0, 1] : undefined;
  const [first, second] = [(low - startZ) / deltaZ, (high - startZ) / deltaZ].sort((a, b) => a - b) as [number, number];
  const from = Math.max(0, first);
  const to = Math.min(1, second);
  return from < to ? [from, to] : undefined;
}

/** Sant när sträckan i delens plan går genom konturen, med hålen fyllda. */
function isSegmentInOutline(from: Vec2, to: Vec2, outline: Polygon): boolean {
  if (isInsideOrOnEdge(from, outline) || isInsideOrOnEdge(to, outline)) return true;
  return outline.some((a, index) => doSegmentsCross(from, to, a, outline[(index + 1) % outline.length] ?? a));
}

function isInsideOrOnEdge(point: Vec2, outline: Polygon): boolean {
  return isPointInPolygon(point, outline, GRAZE_TOLERANCE_MM);
}

function doSegmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const [d1, d2, d3, d4] = [side(c, d, a), side(c, d, b), side(a, b, c), side(a, b, d)];
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(a: Vec3, factor: number): Vec3 {
  return { x: a.x * factor, y: a.y * factor, z: a.z * factor };
}

function lerp2(a: Vec3, b: Vec3, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
