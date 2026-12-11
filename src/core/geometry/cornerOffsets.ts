import type { Segment3 } from './mergeParallelSegments';
import type { Mm, Vec3 } from './vector';
import { length3, subtract3 } from './vector';

/** Sträckan delas i bitar av högst så här många mm, så att den bara flyttas där den ligger i ett hörn. */
const PIECE_LENGTH_MM = 8;
/** En yta vars utåtriktning har så stor lodrät del räknas som vänd uppåt (lutar högst cirka 70°). */
const UPWARD_FACING_MIN = 0.3;

/** Två ytor vars utåtriktningar har så här stor skalärprodukt ligger mot varandra (rygg mot rygg). */
const FACING_EACH_OTHER_MAX = -0.9;

export interface CornerShiftOptions {
  /** Strängens radie: så långt flyttas den ut från ytorna. */
  radius: Mm;
  /**
   * Åt vilket håll kanten pekar ut från delens material, i delens plan. Behövs när delens yta ligger
   * rygg mot rygg med den andra ytan, t.ex. en bakvägg som ligger mot kanten av en annan byggnads vägg:
   * hörnet ligger då vid kanten av ytan som möts, och strängen flyttas ut från kanten.
   */
  edgeOutward?: Vec3;
}

/**
 * Flyttar de delar av sträckan som ligger i ett hörn som går inåt (där en yta
 * möter en annan) en strängradie ut från den andra ytan och en strängradie
 * upp från delen den sitter på, så att strängen ligger an mot väggen och syns
 * nästan helt, i stället för att sitta halvt inne i väggen och delen. Hos en
 * del som lutar flyttas den rakt upp och inte längs ytans normal, så att två
 * takskivor som möts i en nock flyttas lika och kanterna inte glider isär.
 * `findOtherNormal` ger den andra ytans utåtriktning för en punkt i ett
 * sådant hörn. Bitar i samma hörn blir en sträcka.
 *
 * Ligger delens yta rygg mot rygg med den andra ytan (skalärprodukt nära −1) tar de två flyttarna ut
 * varandra, och hörnet är där delens kant slutar mot den andra ytan: då flyttas strängen ut från
 * kanten (`edgeOutward`) i stället.
 */
export function shiftIntoCorners(
  segment: Segment3,
  ownerNormal: Vec3,
  findOtherNormal: (point: Vec3) => Vec3 | undefined,
  options: CornerShiftOptions,
): Segment3[] {
  const count = Math.max(1, Math.ceil(length3(subtract3(segment.end, segment.start)) / PIECE_LENGTH_MM));
  const pointAt = (t: number) => lerp(segment.start, segment.end, t);
  const offsets = Array.from({ length: count }, (_, index) => {
    const other = findOtherNormal(pointAt((index + 0.5) / count));
    return other ? findCornerShift(ownerNormal, other, options) : undefined;
  });
  const pieces: Segment3[] = [];
  let first = 0;
  for (let index = 1; index <= count; index++) {
    if (index < count && isSameOffset(offsets[index], offsets[first])) continue;
    const shift = offsets[first];
    const [start, end] = [pointAt(first / count), pointAt(index / count)];
    const piece = shift ? { start: add(start, shift), end: add(end, shift) } : { start, end };
    pieces.push(piece);
    first = index;
  }
  return pieces;
}

/**
 * Hur långt strängen flyttas i ett hörn som går inåt, där delens yta (`ownerNormal`) möter en annan yta
 * (`otherNormal`): ut från den andra ytan och upp från delen, eller ut från kanten när ytorna ligger rygg
 * mot rygg. Inget när ytorna ligger rygg mot rygg och kantens riktning saknas.
 */
export function findCornerShift(ownerNormal: Vec3, otherNormal: Vec3, { radius, edgeOutward }: CornerShiftOptions): Vec3 | undefined {
  if (dot(otherNormal, ownerNormal) > FACING_EACH_OTHER_MAX) return scale(add(otherNormal, liftDirectionOf(ownerNormal)), radius);
  return edgeOutward ? scale(add(otherNormal, edgeOutward), radius) : undefined;
}

/** Åt vilket håll strängen lyfts från delen: rakt upp för en yta som vetter uppåt, annars ytans utåtriktning. */
function liftDirectionOf(ownerNormal: Vec3): Vec3 {
  return ownerNormal.y > UPWARD_FACING_MIN ? { x: 0, y: 1, z: 0 } : ownerNormal;
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function isSameOffset(a: Vec3 | undefined, b: Vec3 | undefined): boolean {
  if (!a || !b) return !a && !b;
  return length3(subtract3(a, b)) < 1e-6;
}

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(a: Vec3, factor: number): Vec3 {
  return { x: a.x * factor, y: a.y * factor, z: a.z * factor };
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}
