import type { Mm, Vec3 } from './vector';
import { length3, subtract3 } from './vector';

/** Så stor del av sista sträckan en ände högst kortas, i så här många steg. */
const MAX_TRIM_SHARE = 0.5;
const TRIM_STEPS = 40;
/** Kanter som lutar mer än så här mot varandra räknas inte som parallella. */
const PARALLEL_TOLERANCE_DEGREES = 10;

/**
 * Tar bort sträckor i `lines` som redan täcks av en kant i `covering`: en
 * parallell kant där båda ändarna ligger närmare än `distance`, så att
 * strängarna går ihop. Det som blir kvar av en linje delas i bitar. Används
 * för att lägga en rand ovanpå en annan utan att den blir dubbelt tjock där
 * de ligger intill varandra, t.ex. ett dörrblads gångjärnskant intill hålets rand.
 * Ändarna kortas bara tills de ligger närmare än `trimDistance` från den täckande kanten, så att det inte blir något glapp mellan strängarna.
 */
export function dropCoveredLines(lines: readonly Vec3[][], covering: readonly Vec3[][], distance: Mm, trimDistance: Mm = distance): Vec3[][] {
  const coveringSegments = covering.flatMap((line) => line.slice(1).map((point, index) => [line[index] as Vec3, point] as const));
  const result: Vec3[][] = [];
  for (const line of lines) {
    let run: Vec3[] = [];
    line.slice(1).forEach((end, index) => {
      const start = line[index] as Vec3;
      if (coveringSegments.some((other) => isCoveredBy(start, end, other, distance))) {
        if (run.length > 1) result.push(run);
        run = [];
        return;
      }
      if (run.length === 0) run.push(start);
      run.push(end);
    });
    if (run.length > 1) result.push(run);
  }
  return result.map((run) => trimRunEnds(run, coveringSegments, trimDistance));
}

/**
 * Kortar ändarna på en linje där de ligger inom avståndet från en täckande
 * kant, t.ex. början av dörrbladets överkant där den går ut från hålets hörn,
 * så att strängarna rör vid varandra i stället för att ligga över varandra.
 */
function trimRunEnds(run: Vec3[], covering: readonly (readonly [Vec3, Vec3])[], distance: Mm): Vec3[] {
  const result = [...run];
  const isNear = (point: Vec3) => covering.some((other) => distanceToSegment(point, other[0], other[1]) < distance);
  for (const isStart of [true, false]) {
    const endIndex = isStart ? 0 : result.length - 1;
    const neighbor = result[isStart ? 1 : result.length - 2] as Vec3;
    const end = result[endIndex] as Vec3;
    if (!isNear(end)) continue;
    const span = length3(subtract3(end, neighbor));
    let trimmed = end;
    for (let step = 1; step <= TRIM_STEPS; step++) {
      const t = (step / TRIM_STEPS) * MAX_TRIM_SHARE;
      trimmed = { x: end.x + (neighbor.x - end.x) * t, y: end.y + (neighbor.y - end.y) * t, z: end.z + (neighbor.z - end.z) * t };
      if (!isNear(trimmed)) break;
    }
    if (span > 0 && !isNear(trimmed)) result[endIndex] = trimmed;
  }
  return result;
}

function isCoveredBy(start: Vec3, end: Vec3, other: readonly [Vec3, Vec3], distance: Mm): boolean {
  const [direction, otherDirection] = [subtract3(end, start), subtract3(other[1], other[0])];
  const [size, otherSize] = [length3(direction), length3(otherDirection)];
  if (size === 0 || otherSize === 0) return false;
  const cosine = Math.abs(direction.x * otherDirection.x + direction.y * otherDirection.y + direction.z * otherDirection.z) / (size * otherSize);
  if (Math.acos(Math.min(1, cosine)) > (PARALLEL_TOLERANCE_DEGREES * Math.PI) / 180) return false;
  return distanceToSegment(start, other[0], other[1]) <= distance && distanceToSegment(end, other[0], other[1]) <= distance;
}

function distanceToSegment(point: Vec3, start: Vec3, end: Vec3): Mm {
  const direction = subtract3(end, start);
  const lengthSquared = direction.x * direction.x + direction.y * direction.y + direction.z * direction.z;
  const offset = subtract3(point, start);
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, (offset.x * direction.x + offset.y * direction.y + offset.z * direction.z) / lengthSquared));
  return length3(subtract3(point, { x: start.x + direction.x * t, y: start.y + direction.y * t, z: start.z + direction.z * t }));
}
