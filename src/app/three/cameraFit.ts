import { transformPoint } from '../../core/geometry/matrix';
import { cross3, dot3, vec3 } from '../../core/geometry/vector';
import type { Mm, Vec3 } from '../../core/geometry/vector';
import type { Part } from '../../core/model/part';

/**
 * Marginalen runt huset när vyn centreras, som andel av bildens bredd och
 * höjd på varje sida (ägarens önskan: närmare än förut men med luft i kanterna; 10 % var för tight).
 * Den räknas från kanten av den fria ytan, innanför knapparna och tipset ovanpå vyn.
 */
export const FIT_MARGIN_SHARE = 0.15;
/** Varv där siktpunkten flyttas i sidled så att huset hamnar mitt i den fria ytan. */
const CENTERING_ROUNDS = 6;
/** Riktningar närmare lodrätt än så här ger ingen säker sidled. */
const VERTICAL_EPSILON = 1e-6;
/**
 * Högst så mycket av höjden på varje sida räknas som täckt. Bildens mitt, där
 * kameran siktar, måste ligga i den fria ytan.
 */
const MAX_COVERED_SHARE = 0.35;

/** Märker knappar och text ovanpå 3D-vyn, med värdet "top" eller "bottom", så att Centrera håller huset fritt från dem. */
export const COVERS_VIEW_ATTRIBUTE = 'data-covers-view';

export interface CameraFrame {
  /** Kamerans läge nu; bara riktningen mot huset används och den ändras inte. */
  position: Vec3;
  up: Vec3;
  verticalFovDegrees: number;
  aspectRatio: number;
  /** Andel av bildens höjd upptill och nertill som täcks av knappar eller text ovanpå vyn. */
  coveredTopShare?: number;
  coveredBottomShare?: number;
}

export interface FittedCamera {
  position: Vec3;
  target: Vec3;
}

/** Ytan där huset får synas, i bildens koordinater från −1 till 1 (y uppåt). */
interface FreeWindow {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** Kamerans riktningar, synfältet som tangenter och ytan huset ska rymmas i. */
interface ViewBasis {
  towardCamera: Vec3;
  right: Vec3;
  up: Vec3;
  tanHorizontal: number;
  tanVertical: number;
  window: FreeWindow;
}

/**
 * Var kameran ska stå för att alla delarnas hörn ska synas med marginalen
 * runt sig, sett från samma håll som nu. Avståndet räknas exakt ur varje hörn
 * och synfältet på bredden och höjden, så att huset fyller bilden lika bra
 * på en bred dator som på en smal mobil, för låga hus och höga torn.
 */
export function fitCameraToParts(parts: readonly Part[], frame: CameraFrame): FittedCamera | undefined {
  const points = listCornerPoints(parts);
  if (points.length === 0) return undefined;
  let target = boxCenter(points);
  const towardCamera = normalize(subtract(frame.position, target)) ?? vec3(0, 0, 1);
  const right = normalize(cross3(frame.up, towardCamera)) ?? normalize(cross3(vec3(0, 0, -1), towardCamera)) ?? vec3(1, 0, 0);
  const up = cross3(towardCamera, right);
  const tanVertical = Math.tan((frame.verticalFovDegrees * Math.PI) / 360);
  const basis: ViewBasis = { towardCamera, right, up, tanVertical, tanHorizontal: tanVertical * frame.aspectRatio, window: measureFreeWindow(frame) };
  const windowCenter = { x: (basis.window.left + basis.window.right) / 2, y: (basis.window.bottom + basis.window.top) / 2 };
  const measureDistance = (from: Vec3): Mm => Math.max(...points.map((point) => requiredDistance(subtract(point, from), basis)));
  for (let round = 0; round < CENTERING_ROUNDS; round++) {
    const distance = measureDistance(target);
    const center = measureScreenCenter(
      points.map((point) => subtract(point, target)),
      distance,
      basis,
    );
    const shiftX = (center.x - windowCenter.x) * distance * basis.tanHorizontal;
    const shiftY = (center.y - windowCenter.y) * distance * tanVertical;
    target = add(target, add(scale(right, shiftX), scale(up, shiftY)));
  }
  return { target, position: add(target, scale(towardCamera, measureDistance(target))) };
}

function measureFreeWindow(frame: CameraFrame): FreeWindow {
  const margin = 2 * FIT_MARGIN_SHARE;
  const coveredTop = clampCovered(frame.coveredTopShare);
  const coveredBottom = clampCovered(frame.coveredBottomShare);
  return { left: -1 + margin, right: 1 - margin, bottom: -1 + 2 * coveredBottom + margin, top: 1 - 2 * coveredTop - margin };
}

function clampCovered(share: number | undefined): number {
  return Math.min(MAX_COVERED_SHARE, Math.max(0, share ?? 0));
}

/**
 * Hur långt bort kameran minst ska stå för att punkten ska synas innanför den
 * fria ytan. Punkten syns på höjden y / (djup · tan) och djupet växer med avståndet.
 */
function requiredDistance(offset: Vec3, { towardCamera, right, up, tanHorizontal, tanVertical, window }: ViewBasis): Mm {
  const across = dot3(offset, right);
  const above = dot3(offset, up);
  const forHorizontal = across / (tanHorizontal * (across >= 0 ? window.right : window.left));
  const forVertical = above / (tanVertical * (above >= 0 ? window.top : window.bottom));
  return dot3(offset, towardCamera) + Math.max(forHorizontal, forVertical, 0);
}

/** Mitten av husets bild, i bildens koordinater. */
function measureScreenCenter(offsets: Vec3[], distance: Mm, { towardCamera, right, up, tanHorizontal, tanVertical }: ViewBasis): { x: number; y: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const offset of offsets) {
    const depth = distance - dot3(offset, towardCamera);
    const x = dot3(offset, right) / (depth * tanHorizontal);
    const y = dot3(offset, up) / (depth * tanVertical);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function listCornerPoints(parts: readonly Part[]): Vec3[] {
  return parts.flatMap((part) =>
    part.outline.flatMap((point) => [0, part.thickness].map((depth) => transformPoint(part.transform, vec3(point.x, point.y, depth)))),
  );
}

function boxCenter(points: Vec3[]): Vec3 {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const zs = points.map((point) => point.z);
  return vec3((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2);
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return vec3(a.x - b.x, a.y - b.y, a.z - b.z);
}

function add(a: Vec3, b: Vec3): Vec3 {
  return vec3(a.x + b.x, a.y + b.y, a.z + b.z);
}

function scale(a: Vec3, factor: number): Vec3 {
  return vec3(a.x * factor, a.y * factor, a.z * factor);
}

function normalize(a: Vec3): Vec3 | undefined {
  const length = Math.hypot(a.x, a.y, a.z);
  return length > VERTICAL_EPSILON ? scale(a, 1 / length) : undefined;
}
