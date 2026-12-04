import type { Polygon } from './polygon';
import type { Vec2 } from './vector';

/** Konvexa höljet moturs (Andrews algoritm). Används för hur stor yta ett objekt tar i en kopplingspunkt. */
export function convexHull(points: readonly Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length < 3) return sorted;
  const lower = buildChain(sorted);
  const upper = buildChain([...sorted].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function buildChain(points: Vec2[]): Vec2[] {
  const chain: Vec2[] = [];
  for (const point of points) {
    while (isNotLeftTurn(chain, point)) chain.pop();
    chain.push(point);
  }
  return chain;
}

function isNotLeftTurn(chain: Vec2[], point: Vec2): boolean {
  const a = chain.at(-2);
  const b = chain.at(-1);
  return a !== undefined && b !== undefined && turn(a, b, point) <= 0;
}

/** Positiv när a → b → c svänger moturs. */
function turn(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** Om punkten ligger i polygonen eller på dess kant, med en tolerans i mm. */
export function isPointInPolygon(point: Vec2, polygon: Polygon, toleranceMm: number): boolean {
  // Testet för inuti är billigare än avståndet till kanten och räcker när punkten ligger inuti.
  if (isStrictlyInside(point, polygon)) return true;
  return distanceToBoundary(point, polygon) <= toleranceMm;
}

/** Sant när en stråle från punkten korsar kanten ett udda antal gånger. */
function isStrictlyInside(point: Vec2, polygon: Polygon): boolean {
  let isInside = false;
  for (const [index, a] of polygon.entries()) {
    const b = polygon[(index + 1) % polygon.length] ?? a;
    const crosses = a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) isInside = !isInside;
  }
  return isInside;
}

/** Kortaste avståndet från punkten till polygonens kant, i mm. Infinity för en tom polygon. */
export function distanceToBoundary(point: Vec2, polygon: Polygon): number {
  // En loop i stället för Math.min(...map), som skapar en lista för varje punkt; anropas mycket ofta.
  let shortest = Infinity;
  for (const [index, a] of polygon.entries()) {
    const distance = distanceToSegment(point, a, polygon[(index + 1) % polygon.length] ?? a);
    if (distance < shortest) shortest = distance;
  }
  return shortest;
}

function distanceToSegment(point: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

/** Hörn i cirkeln runt varje punkt i `growConvexHull`, delbart med 4 så att vågräta och lodräta kanter flyttas exakt. */
const ROUND_SEGMENTS = 32;

/**
 * Konvexa höljet runt punkterna förstorat med avståndet åt alla håll, med
 * rundade hörn: höljet runt en cirkel kring varje punkt. Cirkelns hörn ligger
 * på cirkeln, så en sned kant kan hamna högst avståndet · (1 − cos(π/32)), under 0,5 %, för nära.
 */
export function growConvexHull(points: readonly Vec2[], distance: number): Vec2[] {
  const circle = Array.from({ length: ROUND_SEGMENTS }, (_, index) => {
    const angle = (2 * Math.PI * index) / ROUND_SEGMENTS;
    return { x: distance * Math.cos(angle), y: distance * Math.sin(angle) };
  });
  // Höljet runt cirklarna har bara hörn från cirklarna kring höljets egna hörn, så de inre punkterna tas bort först; det är mycket färre punkter att sortera.
  return convexHull(convexHull(points).flatMap((point) => circle.map((offset) => ({ x: point.x + offset.x, y: point.y + offset.y }))));
}
