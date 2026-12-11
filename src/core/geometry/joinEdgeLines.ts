import type { Mm, Vec3 } from './vector';
import { length3, subtract3 } from './vector';

/** Ändar närmare än så här är samma punkt, t.ex. två kanter i hörnet på samma del. */
const SAME_POINT_MM = 0.5;
/** Två punkter närmare än så här räknas som samma när en kedja sätts ihop. */
const IDENTICAL_POINT_MM = 1e-6;
/** En topp ska ha kanterna minst så här mycket lägre i andra änden, så att en vågrät kant inte räknas. */
const PEAK_MIN_DROP_MM = 1;
/** Två raka kanter möts där deras linjer kommer närmast, om ändarna då flyttas högst så här mycket. */
const MAX_MEETING_SHIFT_MM = 10;
/** En fri ände som flyttas längs sin kant ska komma så här nära den andra linjen, annars flyttas den inte. */
const REACH_TOLERANCE_MM = 1;
/** Två raka kanter räknas som skärande om linjerna går så här nära varandra, t.ex. två kanter i ett hörn. */
const CROSSING_TOLERANCE_MM = 0.5;

interface LineEnd {
  lineIndex: number;
  isStart: boolean;
  point: Vec3;
}

/**
 * Fogar ihop linjer som möts. Först slås ändar som sammanfaller ihop, sedan
 * fria ändar närmare än `joinDistance`, t.ex. där två takfall möts i nocken.
 * Ändarna flyttas till mitten av sin grupp, och där precis två linjer möts
 * blir de en linje, så att randen går obruten runt hörnet. En rak kant
 * behåller alltid sin riktning (ägarens önskan): dess ände flyttas bara
 * längs kanten, så att t.ex. ett hörn inte blir snett för att takets hörn
 * ligger en bit vid sidan. En linje som går runt och möter sig själv slutar i
 * samma punkt som den börjar.
 */
export function joinEdgeLines(lines: readonly Vec3[][], joinDistance: Mm): Vec3[][] {
  const usable = lines.filter((line) => line.length >= 2).map((line) => [...line]);
  const ends: LineEnd[] = usable.flatMap((line, lineIndex) => [
    { lineIndex, isStart: true, point: line[0] as Vec3 },
    { lineIndex, isStart: false, point: line[line.length - 1] as Vec3 },
  ]);
  const exact = clusterEnds(ends, SAME_POINT_MM);
  const free = exact.filter((group) => group.length === 1).map((group) => group[0] as LineEnd);
  const groups = [...exact.filter((group) => group.length > 1), ...clusterEnds(free, joinDistance)];
  // Raka ändar där flera kanter möts lämnas där de är och knyts till mitten med en kort sträng.
  const settledEnds = new Set<Vec3>();
  const bridges: Vec3[][] = [];
  const joinedGroups: LineEnd[][] = [];
  for (const group of groups) {
    const peak = group.length > 2 ? findPeak(group, usable) : undefined;
    // En topp, t.ex. två takkanter som möts i nocken sedd från gaveln, blir en obruten linje mellan kanternas ändar, i nockens höjd; ändarna ligger kvar så att kristyren inte läggs ovanpå nockens sträng.
    const center = averageOf(group.map((end) => end.point));
    const target = findStraightMeetingPoint(group, usable) ?? center;
    for (const end of group) {
      const line = usable[end.lineIndex] as Vec3[];
      const endIndex = end.isStart ? 0 : line.length - 1;
      const isInPeak = peak?.ends.includes(end) === true;
      if (line.length !== 2) line[endIndex] = target;
      // Där flera kanter möts, t.ex. två takkanter och nocken, ligger de redan så nära att strängarna rör vid varandra: en rak kant lämnas där den är, i stället för att dras ut till en punkt i luften.
      else if (isInPeak) continue;
      else if (group.length === 2) line[endIndex] = moveAlongLine(line[end.isStart ? 1 : 0] as Vec3, end.point, target);
      else if (group.length > 2) {
        settledEnds.add(end.point);
        if (length3(subtract3(end.point, center)) > IDENTICAL_POINT_MM) bridges.push([end.point, center]);
      }
    }
    joinedGroups.push(peak ? peak.ends : group);
  }
  const chains = chainLines(usable, joinedGroups);
  snapLooseEnds(chains, joinDistance, settledEnds);
  return [...chains, ...bridges];
}

/**
 * Flyttar en ände som inte möter någon annan ände till närmaste punkt på en
 * annan linje inom avståndet, så att t.ex. väggens hörn når upp till takets
 * kant i stället för att sluta en bit under.
 */
function snapLooseEnds(chains: Vec3[][], distance: Mm, settledEnds: ReadonlySet<Vec3>): void {
  chains.forEach((chain, chainIndex) => {
    if (chain.length < 2 || chain[0] === chain[chain.length - 1]) return;
    for (const endIndex of [0, chain.length - 1]) {
      const end = chain[endIndex] as Vec3;
      if (settledEnds.has(end)) continue;
      const neighbor = chain[endIndex === 0 ? 1 : chain.length - 2] as Vec3;
      let nearest: { moved: Vec3; gap: Mm } | undefined;
      chains.forEach((other, otherIndex) => {
        if (otherIndex === chainIndex) return;
        for (let index = 1; index < other.length; index++) {
          const [start, stop] = [other[index - 1] as Vec3, other[index] as Vec3];
          const point = closestPointOnSegment(end, start, stop);
          const gap = length3(subtract3(point, end));
          if (gap <= SAME_POINT_MM || gap > distance || (nearest && gap >= nearest.gap)) continue;
          // Änden flyttas bara längs sin kant, och bara om den då når linjen; annars, t.ex. när takets kant ligger en bit vid sidan, skulle den gå in i delen som döljer resten av kanten.
          const moved = moveAlongLine(neighbor, end, point);
          if (length3(subtract3(closestPointOnSegment(moved, start, stop), moved)) <= REACH_TOLERANCE_MM) nearest = { moved, gap };
        }
      });
      if (nearest) chain[endIndex] = nearest.moved;
    }
  });
}

/**
 * Två raka kanter i gruppen som möts i en topp: de skär varandra i en punkt
 * och båda andra ändarna ligger lägre (y är upp), t.ex. de två takkanterna på
 * var sin sida om nocken. Ger paret och punkten där de möts.
 */
function findPeak(group: readonly LineEnd[], lines: readonly Vec3[][]): { ends: LineEnd[]; point: Vec3 } | undefined {
  let best: { ends: LineEnd[]; point: Vec3; shift: Mm } | undefined;
  group.forEach((first, index) => {
    for (const second of group.slice(index + 1)) {
      const [lineA, lineB] = [lines[first.lineIndex] as Vec3[], lines[second.lineIndex] as Vec3[]];
      const point = findCrossingPoint(lineA, lineB);
      if (!point || first.lineIndex === second.lineIndex) continue;
      const others = [lineA[first.isStart ? 1 : 0] as Vec3, lineB[second.isStart ? 1 : 0] as Vec3];
      const isPeak = others.every((other) => other.y < point.y - PEAK_MIN_DROP_MM);
      const shift = Math.max(length3(subtract3(point, first.point)), length3(subtract3(point, second.point)));
      if (isPeak && shift <= MAX_MEETING_SHIFT_MM && (!best || shift < best.shift)) best = { ends: [first, second], point, shift };
    }
  });
  return best;
}

/**
 * Där raka kanter möts är mötespunkten där två av dem skär varandra, så att
 * kanterna behåller sin riktning och ändå möts i hörnet. Skär flera par
 * varandra väljs paret vars ändar flyttas minst. Ger inget om inget par skär
 * varandra, t.ex. om någon kant är en kurva eller alla är parallella.
 */
function findStraightMeetingPoint(group: readonly LineEnd[], lines: readonly Vec3[][]): Vec3 | undefined {
  let best: { point: Vec3; shift: Mm } | undefined;
  group.forEach((first, index) => {
    for (const second of group.slice(index + 1)) {
      const point = findCrossingPoint(lines[first.lineIndex] as Vec3[], lines[second.lineIndex] as Vec3[]);
      if (!point) continue;
      const shift = Math.max(length3(subtract3(point, first.point)), length3(subtract3(point, second.point)));
      if (shift <= MAX_MEETING_SHIFT_MM && (!best || shift < best.shift)) best = { point, shift };
    }
  });
  return best?.point;
}

/** Punkten där två raka kanters linjer skär varandra, om de gör det (på högst `CROSSING_TOLERANCE_MM` när). */
function findCrossingPoint(lineA: readonly Vec3[], lineB: readonly Vec3[]): Vec3 | undefined {
  if (lineA.length !== 2 || lineB.length !== 2) return undefined;
  const [a0, a1, b0, b1] = [lineA[0] as Vec3, lineA[1] as Vec3, lineB[0] as Vec3, lineB[1] as Vec3];
  const [d1, d2, r] = [subtract3(a1, a0), subtract3(b1, b0), subtract3(a0, b0)];
  const dot = (p: Vec3, q: Vec3) => p.x * q.x + p.y * q.y + p.z * q.z;
  const [a, b, c, d, e] = [dot(d1, d1), dot(d1, d2), dot(d2, d2), dot(d1, r), dot(d2, r)];
  const denominator = a * c - b * b;
  if (a === 0 || c === 0 || denominator < 0.01 * a * c) return undefined;
  const [s, t] = [(b * e - c * d) / denominator, (a * e - b * d) / denominator];
  const onA = { x: a0.x + d1.x * s, y: a0.y + d1.y * s, z: a0.z + d1.z * s };
  const onB = { x: b0.x + d2.x * t, y: b0.y + d2.y * t, z: b0.z + d2.z * t };
  if (length3(subtract3(onA, onB)) > CROSSING_TOLERANCE_MM) return undefined;
  // Skär linjerna varandra är det samma punkt, som får exakt samma värden så att en sluten linje stänger.
  return { x: (onA.x + onB.x) / 2, y: (onA.y + onB.y) / 2, z: (onA.z + onB.z) / 2 };
}

/**
 * Flyttar änden `end` av kanten från `neighbor` så nära `target` som möjligt
 * utan att kanten byter riktning: bara längs kanten, och aldrig förbi grannen.
 */
function moveAlongLine(neighbor: Vec3, end: Vec3, target: Vec3): Vec3 {
  const direction = subtract3(end, neighbor);
  const lengthSquared = direction.x * direction.x + direction.y * direction.y + direction.z * direction.z;
  if (lengthSquared === 0) return end;
  const offset = subtract3(target, neighbor);
  const t = Math.max(0.1, (offset.x * direction.x + offset.y * direction.y + offset.z * direction.z) / lengthSquared);
  const moved = { x: neighbor.x + direction.x * t, y: neighbor.y + direction.y * t, z: neighbor.z + direction.z * t };
  // Ligger målet redan på kanten används det som det är, så att en sluten linje fortfarande slutar där den börjar.
  return length3(subtract3(moved, target)) < IDENTICAL_POINT_MM ? target : moved;
}

function closestPointOnSegment(point: Vec3, start: Vec3, end: Vec3): Vec3 {
  const direction = subtract3(end, start);
  const lengthSquared = direction.x * direction.x + direction.y * direction.y + direction.z * direction.z;
  const offset = subtract3(point, start);
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, (offset.x * direction.x + offset.y * direction.y + offset.z * direction.z) / lengthSquared));
  return { x: start.x + direction.x * t, y: start.y + direction.y * t, z: start.z + direction.z * t };
}

/**
 * Grupperar ändar, närmaste par först. Två grupper slås bara ihop när alla
 * ändar i dem ligger inom avståndet från varandra och ingen linje får båda
 * sina ändar i gruppen, så att t.ex. korta bitar längs en båge inte dras ihop
 * till en klump.
 */
function clusterEnds(ends: readonly LineEnd[], distance: Mm): LineEnd[][] {
  const cellSize = Math.max(distance, SAME_POINT_MM);
  const keyOf = (point: Vec3, dx = 0, dy = 0, dz = 0) =>
    `${Math.floor(point.x / cellSize) + dx},${Math.floor(point.y / cellSize) + dy},${Math.floor(point.z / cellSize) + dz}`;
  const cells = new Map<string, number[]>();
  ends.forEach((end, index) => {
    const key = keyOf(end.point);
    cells.set(key, [...(cells.get(key) ?? []), index]);
  });
  const pairs: { a: number; b: number; gap: Mm }[] = [];
  ends.forEach((end, a) => {
    for (const b of listNeighbors(end.point, cells, keyOf)) {
      if (b <= a) continue;
      const gap = length3(subtract3((ends[b] as LineEnd).point, end.point));
      if (gap <= distance) pairs.push({ a, b, gap });
    }
  });
  pairs.sort((first, second) => first.gap - second.gap);
  const groupOf = ends.map((_, index) => index);
  const members = ends.map((_, index) => [index]);
  for (const { a, b } of pairs) {
    const [groupA, groupB] = [groupOf[a] as number, groupOf[b] as number];
    if (groupA === groupB) continue;
    const joined = [...(members[groupA] as number[]), ...(members[groupB] as number[])];
    const lineIndices = joined.map((index) => (ends[index] as LineEnd).lineIndex);
    if (new Set(lineIndices).size < lineIndices.length) continue;
    const isCompact = joined.every((first) =>
      joined.every((second) => length3(subtract3((ends[first] as LineEnd).point, (ends[second] as LineEnd).point)) <= distance),
    );
    if (!isCompact) continue;
    members[groupA] = joined;
    members[groupB] = [];
    for (const index of joined) groupOf[index] = groupA;
  }
  return members.filter((group) => group.length > 0).map((group) => group.map((index) => ends[index] as LineEnd));
}

function listNeighbors(point: Vec3, cells: Map<string, number[]>, keyOf: (point: Vec3, dx: number, dy: number, dz: number) => string): number[] {
  const near: number[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) near.push(...(cells.get(keyOf(point, dx, dy, dz)) ?? []));
  return near;
}

/** Sätter ihop linjerna genom grupper där precis två ändar möts. */
function chainLines(lines: readonly Vec3[][], groups: readonly LineEnd[][]): Vec3[][] {
  const endKey = (lineIndex: number, isStart: boolean) => `${lineIndex}:${isStart ? 's' : 'e'}`;
  const partnerOf = new Map<string, LineEnd>();
  for (const group of groups) {
    const [a, b] = group;
    if (group.length !== 2 || !a || !b) continue;
    partnerOf.set(endKey(a.lineIndex, a.isStart), b);
    partnerOf.set(endKey(b.lineIndex, b.isStart), a);
  }
  const hasPartner = (lineIndex: number, isStart: boolean) => partnerOf.has(endKey(lineIndex, isStart));
  const indices = lines.map((_, index) => index);
  // Först linjer med en fri ände, så att öppna kedjor börjar i en ände; sedan slingorna.
  const order = [...indices.filter((index) => !hasPartner(index, true) || !hasPartner(index, false)), ...indices];
  const isUsed = new Array<boolean>(lines.length).fill(false);
  const chains: Vec3[][] = [];
  for (const first of order) {
    if (isUsed[first]) continue;
    isUsed[first] = true;
    const isForward = !hasPartner(first, true) || hasPartner(first, false);
    const line = lines[first] as Vec3[];
    const chain = isForward ? [...line] : [...line].reverse();
    let tail = partnerOf.get(endKey(first, !isForward));
    while (tail && !isUsed[tail.lineIndex]) {
      isUsed[tail.lineIndex] = true;
      const next = lines[tail.lineIndex] as Vec3[];
      const continuation = tail.isStart ? next : [...next].reverse();
      // Ändarna som möts kan ligga en aning isär när kanterna behåller sin riktning; då behålls båda punkterna.
      const isSamePoint = length3(subtract3(continuation[0] as Vec3, chain[chain.length - 1] as Vec3)) < IDENTICAL_POINT_MM;
      chain.push(...(isSamePoint ? continuation.slice(1) : continuation));
      tail = partnerOf.get(endKey(tail.lineIndex, !tail.isStart));
    }
    chains.push(chain);
  }
  return chains;
}

function averageOf(points: readonly Vec3[]): Vec3 {
  const sum = points.reduce((total, point) => ({ x: total.x + point.x, y: total.y + point.y, z: total.z + point.z }), { x: 0, y: 0, z: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length, z: sum.z / points.length };
}
