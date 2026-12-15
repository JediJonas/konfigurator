import type { Part } from '../model/part';
import { isEnclosed, measureWorldBox, prepareEnclosureParts } from './enclosure';
import { growPolygon } from './growPolygon';
import { findGroundNotches } from './groundNotches';
import { distanceToBoundary, isPointInPolygon } from './hull';
import { dropCoveredLines } from './dropCoveredLines';
import { joinEdgeLines } from './joinEdgeLines';
import { roundLineCorners } from './roundLineCorners';
import { invertRigidMatrix, transformPoint } from './matrix';
import type { Matrix4 } from './matrix';
import { findCornerShift, shiftIntoCorners } from './cornerOffsets';
import { signedArea } from './polygon';
import type { Polygon } from './polygon';
import { mergeParallelSegments } from './mergeParallelSegments';
import type { Segment3 } from './mergeParallelSegments';
import type { Mm, Vec2, Vec3 } from './vector';
import { length3, subtract3 } from './vector';

/**
 * Kanterna prövas i bitar av högst så här många mm, så att en kant som delvis
 * döljs av en annan del bara tappar den dolda biten.
 */
const PIECE_LENGTH_MM = 8;
/** En kant som ligger så här nära en annan del, eller i den, räknas som dold av den. */
const TOUCH_TOLERANCE_MM = 0.5;
/** Kanter på fatet (y nära 0) räknas inte som ytterkanter. */
const GROUND_LEVEL_MM = 0.5;
/** Så många halveringar gränsen mot en dold bit söks med; 8 mm / 2^8 ≈ 0,03 mm. */
const BOUNDARY_STEPS = 8;

/** En rand som går intill en annan närmare än två strängradier plus så här mycket täcks av den. */
const COVER_MARGIN_MM = 1;

/** Ett dörrblads rand går så här stor del av två strängradier från hålets rand, så att strängarna överlappar lite och inget glapp syns. */
const TOUCH_SHARE = 0.8;

export interface OuterEdgeOptions {
  /**
   * Parallella kanter närmare varandra än så här blir en, i mitten mellan dem,
   * t.ex. två hål på var sin sida om en smal list. Fria ändar så här nära
   * varandra fogas ihop, t.ex. där två takfall möts i nocken.
   */
  mergeDistance: Mm;
  /**
   * Kanterna runt hål flyttas så här långt ut från hålet, in på delens yta,
   * så att randen ligger på ytan runt hålet och inte syns inifrån huset. Det är
   * också avståndet som en del med `hasEdgeBeadOnFront` får randen innanför
   * kanten och ovanför framsidan, så att den ligger kant i kant med delen.
   */
  holeMargin: Mm;
  /**
   * Kanterna runt två hål, eller ett hål och konturen, slås bara ihop när
   * materialet mellan dem är högst så här brett, t.ex. en spröjs. Med mer
   * mellan sig får de var sin rand. Saknas gränsen gäller bara `mergeDistance`.
   */
  maxHoleGap?: Mm;
  /** Topparna på linjerna, t.ex. taknocken, rundas så här mycket; utan värde rundas de inte. */
  cornerRadius?: Mm;
}

/** En sammanhängande ytterkant i världen, som punkter i ordning. */
export type EdgeLine = Vec3[];

/** En slinga av kanter att lägga rand längs: konturen, ett hål eller ett urtag från marken. */
interface BeadRing {
  points: Polygon;
  /** Sant för hål och urtag, där delens material ligger utanför slingan. */
  isHole: boolean;
  isEdgeSkipped: (index: number) => boolean;
}

interface PreparedPart {
  part: Part;
  toLocal: Matrix4;
  outerZs: Mm[];
  min: Vec3;
  max: Vec3;
}

/**
 * Ytterkanterna på delarna i världen: konturens och hålens kanter på delens
 * utsida (båda sidor när delen inte har någon insida); hålens kanter flyttas
 * ut på ytan runt hålet. En kant som ligger i
 * eller mot en annan del är dold, t.ex. en väggs ände i ett hörn där den andra
 * väggen går ut, eller väggens överkant under taket; synliga kanter går ända
 * fram till delen som döljer resten. Kanter som sammanfaller eller ligger tätt
 * parallellt blir en, så att en fog mellan två delar bara får en kant. Kanter
 * som möts fogas ihop till obrutna linjer. Kanter som ligger på fatet eller
 * inuti huset (instängda av delarna) räknas inte, och inte heller kanterna
 * på en del som bara har rand på vissa kanter (`edgeBeadEdges`) utom de valda.
 */
export function listOuterEdges(parts: readonly Part[], options: OuterEdgeOptions): EdgeLine[] {
  const prepared = parts.map(preparePart);
  // Dörrblad och luckor sitter fritt utanför väggen och stänger inget; räknades de kunde ett uppslaget blad, som strålen snuddar, dölja kanten runt sin egen öppning.
  // Delar man ser igenom, t.ex. verandans sidor, stänger inte heller något, så att fönstren bakom dem får kristyr.
  const enclosureParts = prepareEnclosureParts(parts.filter((part) => !isFlap(part) && part.isSeeThrough !== true));
  const segments: Segment3[] = [];
  // Delar med rand på framsidan hålls för sig: deras rand ska stanna på delen och inte slås ihop med eller knytas till andra kanter.
  const faceSegments: Segment3[] = [];
  const separateSegments: Segment3[] = [];
  // Delarnas egna linjer slås inte ihop med varandra, så att t.ex. en smal stolpe behåller ett streck i varje kant.
  const lineSegments: Segment3[] = [];
  prepared.forEach((owner, ownerIndex) => {
    // En del med valda kanter får rand bara där; utan några döljer den ändå andra delars kanter.
    const beadEdges = owner.part.edgeBeadEdges;
    if (beadEdges?.length === 0) return;
    const isOnFace = owner.part.hasEdgeBeadOnFront === true;
    // En del med valda kanter hålls också för sig, med randen på en sida, så att randen går rakt ut till delens hörn utan att knytas till andra kanter.
    const isSeparate = isOnFace || owner.part.hasSeparateEdgeBead === true || beadEdges !== undefined;
    // På framsidan ligger randen innanför konturen och ovanpå ytan, så att den går kant i kant med delen.
    const outline = isOnFace ? growPolygon(owner.part.outline, -options.holeMargin) : owner.part.outline;
    // Urtag som går ner till marken, t.ex. en ingång eller dörr från golvet, får randen ute på ytan som ett hål, så att överkanten ligger i samma höjd som hålens bredvid.
    const isOnGround = (point: Vec2) => transformPoint(owner.part.transform, { x: point.x, y: point.y, z: 0 }).y <= GROUND_LEVEL_MM;
    const notches = isSeparate ? undefined : findGroundNotches(owner.part.outline, isOnGround);
    // Delar med egna linjer (`edgeBeadLines`) får randen längs dem i stället för runt hålen och urtagen från marken.
    const lines = owner.part.edgeBeadLines;
    const rings: BeadRing[] = [
      { points: outline, isHole: false, isEdgeSkipped: (index) => (beadEdges ? !beadEdges.includes(index) : (notches?.edgeIndexes.has(index) ?? false)) },
      ...(lines ? [] : owner.part.holes).map((hole): BeadRing => ({
        points: growPolygon(hole, options.holeMargin),
        isHole: true,
        isEdgeSkipped: () => beadEdges !== undefined,
      })),
      // Slingans sista kant går längs marken och hör inte till konturen.
      ...(lines ? [] : (notches?.loops ?? [])).map((loop): BeadRing => ({
        points: growPolygon(loop, options.holeMargin),
        isHole: true,
        isEdgeSkipped: (index) => index === loop.length - 1,
      })),
    ];
    // Ett dörrblad får sin rand på den sida som vetter utåt bara (framsidan, eller baksidan om bladet är spegelvänt), så att de två sidornas kanter inte ger två sträckor intill varandra.
    const zs = isOnFace
      ? [owner.part.thickness + options.holeMargin]
      : isSeparate
        ? [owner.part.isEdgeBeadOnBack === true ? 0 : owner.part.thickness]
        : owner.outerZs;
    const ringTarget = isOnFace ? faceSegments : isSeparate ? separateSegments : segments;
    const addEdge = ({ from, to }: { from: Vec2; to: Vec2 }, z: Mm, edgeOutward: Vec3, target: Segment3[] = ringTarget, inset?: Mm) => {
      const ownerNormal = findOuterNormal(owner, z);
      const isCovered = (at: Vec3) =>
        at.y <= GROUND_LEVEL_MM ||
        isOnInsideOf(owner, at) ||
        isHidden(at, prepared, ownerIndex) ||
        isEnclosed(findBeadPosition(at, prepared, ownerIndex, { ownerNormal, edgeOutward, radius: options.holeMargin }), enclosureParts);
      const start = transformPoint(owner.part.transform, { x: from.x, y: from.y, z });
      const end = transformPoint(owner.part.transform, { x: to.x, y: to.y, z });
      for (const visible of listVisibleSegments(start, end, isCovered)) {
        const pieces = isOnFace
          ? [visible]
          : shiftIntoCorners(visible, ownerNormal, (point) => findInwardCornerNormal(point, prepared, ownerIndex), {
              radius: options.holeMargin,
              edgeOutward,
            });
        target.push(...(inset === undefined ? pieces : pieces.map((piece) => ({ ...piece, inset }))));
      }
    };
    for (const { points: ring, isHole, isEdgeSkipped } of rings) {
      for (const z of zs) {
        ring.forEach((point, index) => {
          if (isEdgeSkipped(index)) return;
          const next = ring[(index + 1) % ring.length] ?? point;
          // Hålets kant är flyttad ut på ytan, så materialet mellan två hål är bredare än avståndet mellan deras rand.
          addEdge(
            { from: point, to: next },
            z,
            findEdgeOutward(owner, ring, { start: point, end: next }, isHole),
            ringTarget,
            isHole ? options.holeMargin : undefined,
          );
        });
      }
    }
    for (const line of lines ?? []) {
      const shift = { x: line.toward.x * options.holeMargin, y: line.toward.y * options.holeMargin };
      // Materialets kant ligger på andra sidan linjen från ytan den flyttas in på.
      const edgeOutward = rotateDirection(owner.part.transform, { x: -line.toward.x, y: -line.toward.y, z: 0 });
      for (const z of zs)
        addEdge(
          { from: { x: line.start.x + shift.x, y: line.start.y + shift.y }, to: { x: line.end.x + shift.x, y: line.end.y + shift.y } },
          z,
          edgeOutward,
          line.isJoinedToOutline === true ? ringTarget : lineSegments,
        );
    }
  });
  const mergeOptions = { mergeDistance: options.mergeDistance, maxInsetGap: options.maxHoleGap };
  const edges = joinEdgeLines(
    mergeParallelSegments(segments, mergeOptions).map((segment) => [segment.start, segment.end]),
    options.mergeDistance,
  );
  const faceEdges = joinEdgeLines(
    faceSegments.map((segment) => [segment.start, segment.end]),
    0,
  );
  // Hålets rand läggs först; dörrbladets rand läggs sedan runt bladet, men inte där den bara går intill hålets rand (gångjärnskanten), så att den inte blir dubbelt tjock.
  const separateEdges = dropCoveredLines(
    joinEdgeLines(
      mergeParallelSegments(separateSegments, mergeOptions).map((segment) => [segment.start, segment.end]),
      options.mergeDistance,
    ),
    edges,
    options.holeMargin * 2 + COVER_MARGIN_MM,
    options.holeMargin * 2 * TOUCH_SHARE,
  );
  const ownLines = joinEdgeLines(
    lineSegments.map((segment) => [segment.start, segment.end]),
    0,
  );
  const lines = [...edges, ...separateEdges, ...faceEdges, ...ownLines];
  return options.cornerRadius ? lines.map((line) => roundLineCorners(line, options.cornerRadius as Mm)) : lines;
}

/**
 * De synliga sträckorna av en kant. Kanten prövas i bitarnas mitt, och där
 * den går från synlig till dold söks gränsen, så att sträckan går ända fram
 * till delen som döljer resten.
 */
function listVisibleSegments(start: Vec3, end: Vec3, isCovered: (point: Vec3) => boolean): Segment3[] {
  const count = Math.max(1, Math.ceil(length3(subtract3(end, start)) / PIECE_LENGTH_MM));
  const pointAt = (t: number) => lerp(start, end, t);
  const isOnGround = start.y <= GROUND_LEVEL_MM && end.y <= GROUND_LEVEL_MM;
  if (isOnGround) return [];
  const segments: Segment3[] = [];
  let visibleFrom: number | undefined;
  let previousT: number | undefined;
  for (let index = 0; index < count; index++) {
    const t = (index + 0.5) / count;
    const isVisible = !isCovered(pointAt(t));
    if (isVisible && visibleFrom === undefined) visibleFrom = previousT === undefined ? 0 : findCoverBoundary(t, previousT, pointAt, isCovered);
    if (!isVisible && visibleFrom !== undefined && previousT !== undefined) {
      segments.push({ start: pointAt(visibleFrom), end: pointAt(findCoverBoundary(previousT, t, pointAt, isCovered)) });
      visibleFrom = undefined;
    }
    previousT = t;
  }
  if (visibleFrom !== undefined) segments.push({ start: pointAt(visibleFrom), end });
  return segments;
}

/** Gränsen mellan en synlig och en dold punkt på kanten, som läge längs kanten, hittad genom halvering. */
function findCoverBoundary(visibleT: number, coveredT: number, pointAt: (t: number) => Vec3, isCovered: (point: Vec3) => boolean): number {
  let [inside, outside] = [visibleT, coveredT];
  for (let step = 0; step < BOUNDARY_STEPS; step++) {
    const middle = (inside + outside) / 2;
    if (isCovered(pointAt(middle))) outside = middle;
    else inside = middle;
  }
  return inside;
}

/** Utåtriktningen på delens yta vid z, i världen. */
function findOuterNormal(prepared: PreparedPart, z: Mm): Vec3 {
  const sign = z > prepared.part.thickness / 2 ? 1 : -1;
  return rotateDirection(prepared.part.transform, { x: 0, y: 0, z: sign });
}

/**
 * Var strängen ligger för en kant i punkten: i ett hörn som går inåt flyttad som i `shiftIntoCorners`, en
 * strängradie ut från den andra ytan och en upp från delen (eller ut från kantens ände när ytorna ligger rygg
 * mot rygg), annars i punkten. Instängdheten prövas där, eftersom strålarna på själva ytan träffar delarna
 * som möts i hörnet, eller snuddar kanten på en del som slutar jäms med ytan, t.ex. tillbyggnadens gavel
 * längs dess långvägg.
 */
function findBeadPosition(
  point: Vec3,
  parts: readonly PreparedPart[],
  ownerIndex: number,
  { ownerNormal, edgeOutward, radius }: { ownerNormal: Vec3; edgeOutward: Vec3; radius: Mm },
): Vec3 {
  const other = findInwardCornerNormal(point, parts, ownerIndex);
  const shift = other ? findCornerShift(ownerNormal, other, { radius, edgeOutward }) : undefined;
  return shift ? { x: point.x + shift.x, y: point.y + shift.y, z: point.z + shift.z } : point;
}

/** Åt vilket håll en kant på konturen (eller hålet) pekar ut från delens material, i världen och i delens plan. */
function findEdgeOutward(prepared: PreparedPart, ring: Polygon, edge: { start: Vec2; end: Vec2 }, isHole: boolean): Vec3 {
  const [dx, dy] = [edge.end.x - edge.start.x, edge.end.y - edge.start.y];
  const length = Math.hypot(dx, dy) || 1;
  const isCounterClockwise = signedArea(ring) > 0;
  // Utåt ur ringen; för ett hål är det materialets utsida in mot hålet.
  const sign = isCounterClockwise !== isHole ? 1 : -1;
  return rotateDirection(prepared.part.transform, { x: (sign * dy) / length, y: (-sign * dx) / length, z: 0 });
}

function rotateDirection(matrix: Matrix4, direction: Vec3): Vec3 {
  const origin = transformPoint(matrix, { x: 0, y: 0, z: 0 });
  const moved = transformPoint(matrix, direction);
  return { x: moved.x - origin.x, y: moved.y - origin.y, z: moved.z - origin.z };
}

/**
 * Utåtriktningen på en annan dels yta när punkten ligger mitt på den, alltså i ett hörn som går inåt.
 * Annars inget.
 */
function findInwardCornerNormal(point: Vec3, parts: readonly PreparedPart[], ownerIndex: number): Vec3 | undefined {
  // En vanlig loop, eftersom funktionen anropas för varje prövad punkt och `entries()` skapar ett par per del.
  for (let otherIndex = 0; otherIndex < parts.length; otherIndex++) {
    const other = parts[otherIndex];
    if (!other || otherIndex === ownerIndex || !isInBox(point, other)) continue;
    const local = transformPoint(other.toLocal, point);
    const { part } = other;
    const flat = { x: local.x, y: local.y };
    const face = other.outerZs.find((z) => Math.abs(local.z - z) <= TOUCH_TOLERANCE_MM);
    if (face === undefined || !isOuterFaceAt(other, face, flat) || !isPointInPolygon(flat, part.outline, 0)) continue;
    if (part.holes.some((hole) => isPointInPolygon(flat, hole, 0))) continue;
    if ([part.outline, ...part.holes].some((ring) => distanceToBoundary(flat, ring) <= TOUCH_TOLERANCE_MM)) continue;
    return findOuterNormal(other, face);
  }
  return undefined;
}

/** Sant för en del som sitter fritt mot en annan del, t.ex. ett dörrblad eller en lucka, och inte är en del av stommen. */
function isFlap(part: Part): boolean {
  return part.hasSeparateEdgeBead === true || part.hasEdgeBeadOnFront === true;
}

function preparePart(part: Part): PreparedPart {
  // Med områden för insidan prövas båda sidorna, och `isOuterFaceAt` avgör var de vetter ut.
  const outerZs = part.hasInsideAtZero && !part.insideRegions ? [part.thickness] : [0, part.thickness];
  return { part, toLocal: invertRigidMatrix(part.transform), outerZs, ...measureWorldBox(part) };
}

/**
 * Sant när punkten ligger i eller mot en annan del. En kant som ligger mot
 * mitten av den andra delens utsida är ett hörn som går inåt och räknas som
 * synlig. Sammanfaller kanten med en
 * ytterkant på en senare del räknas den inte som dold av den, eftersom den
 * senare delens kant då döljs av denna; så blir en av dem kvar.
 */
function isHidden(point: Vec3, parts: readonly PreparedPart[], ownerIndex: number): boolean {
  return parts.some((other, otherIndex) => {
    if (otherIndex === ownerIndex || !isInBox(point, other)) return false;
    const local = transformPoint(other.toLocal, point);
    const { part } = other;
    if (local.z < -TOUCH_TOLERANCE_MM || local.z > part.thickness + TOUCH_TOLERANCE_MM) return false;
    const flat = { x: local.x, y: local.y };
    if (!isPointInPolygon(flat, part.outline, TOUCH_TOLERANCE_MM)) return false;
    if (part.holes.some((hole) => isPointInPolygon(flat, hole, 0) && distanceToBoundary(flat, hole) > TOUCH_TOLERANCE_MM)) return false;
    const isOnOuterFace = other.outerZs.some((z) => Math.abs(local.z - z) <= TOUCH_TOLERANCE_MM && isOuterFaceAt(other, z, flat));
    const isNearRim = [part.outline, ...part.holes].some((ring) => distanceToBoundary(flat, ring) <= TOUCH_TOLERANCE_MM);
    // Mitt på den andra delens utsida är det ett hörn som går inåt, t.ex. där en tillbyggnad möter väggen: det får också kristyr.
    if (isOnOuterFace && !isNearRim) return false;
    return !(isOnOuterFace && isNearRim && otherIndex > ownerIndex);
  });
}

/** Om en punkt på delens egen sida ligger där sidan vetter in (`Part.insideRegions`). */
function isOnInsideOf(owner: PreparedPart, point: Vec3): boolean {
  if (!owner.part.insideRegions) return false;
  const local = transformPoint(owner.toLocal, point);
  return !isOuterFaceAt(owner, local.z, { x: local.x, y: local.y });
}

/**
 * Om delens sida vid z vetter ut i punkten (i delens plan). En del med
 * områden för insidan (`Part.insideRegions`) vetter in där, t.ex. en
 * sammanslagen vägg som är kyrkans insida nertill men tornets baksida ovanför taket.
 */
function isOuterFaceAt(prepared: PreparedPart, z: Mm, flat: Vec2): boolean {
  if (!prepared.outerZs.some((outer) => Math.abs(z - outer) <= TOUCH_TOLERANCE_MM)) return false;
  const regions = prepared.part.insideRegions;
  if (!regions) return true;
  const side = z < prepared.part.thickness / 2 ? regions.atZero : regions.atThickness;
  return !side.some((region) => isPointInPolygon(flat, region, TOUCH_TOLERANCE_MM));
}

function isInBox(point: Vec3, part: PreparedPart): boolean {
  const t = TOUCH_TOLERANCE_MM;
  return (
    point.x >= part.min.x - t &&
    point.x <= part.max.x + t &&
    point.y >= part.min.y - t &&
    point.y <= part.max.y + t &&
    point.z >= part.min.z - t &&
    point.z <= part.max.z + t
  );
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}
