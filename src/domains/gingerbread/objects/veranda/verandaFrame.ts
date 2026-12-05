import { subtractRegions } from '../../../../core/geometry/clipping';
import { transformPoint } from '../../../../core/geometry/matrix';
import type { Polygon } from '../../../../core/geometry/polygon';
import { signedArea } from '../../../../core/geometry/polygon';
import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import { vec2, vec3 } from '../../../../core/geometry/vector';
import type { WallSide } from '../sectionWalls';
import { listWallSides } from '../sectionWalls';
import type { PartDraft } from '../uprightPart';
import type { VerandaParams } from './verandaParams';

/** Stolparnas bredd sett utifrån, även i hörnen där två väggar möts. */
export const POST_WIDTH_MM = 10;
/** Det längsta fältet mellan två stolpar; blir det längre läggs fler stolpar till av sig själva. */
export const MAX_BAY_MM = 80;
/** Bjälken under taket, som håller ihop stolparna upptill. */
export const BEAM_HEIGHT_MM = 10;
/** Kortare fält än så blir inget fält; då går ingången ända ut till hörnstolparna. */
const MIN_BAY_MM = 10;
/** En öppning lägre än så görs inte, så att räcket och bjälken inte möts i en tunn remsa. */
export const MIN_OPENING_HEIGHT_MM = 10;
/** Öppningen går en bit under golvet, så att den skär rent genom väggens nederkant. */
const OPENING_OVERCUT_MM = 1;

/** Ett fält mellan två stolpar längs väggens ytterkant, från väggens början. */
interface Bay {
  start: Mm;
  end: Mm;
  /** Sant för ingången, som är öppen ner till golvet. */
  isEntrance: boolean;
}

/**
 * Räckets och bjälkens höjd ryms under takfoten med en öppning emellan, så
 * att sidorna blir öppna mellan stolparna.
 */
export function isRailingBelowBeam(params: Pick<VerandaParams, 'railingHeight' | 'wallHeight'>): boolean {
  return params.railingHeight + MIN_OPENING_HEIGHT_MM + BEAM_HEIGHT_MM <= params.wallHeight;
}

/**
 * Fälten mellan stolparna längs en sträcka med en stolpe i varje ände och
 * lika långa fält, inget längre än `MAX_BAY_MM`.
 */
export function listBaysBetween(start: Mm, end: Mm): Bay[] {
  const length = end - start;
  const count = Math.max(1, Math.ceil((length - POST_WIDTH_MM) / (MAX_BAY_MM + POST_WIDTH_MM)));
  const bay = (length - (count + 1) * POST_WIDTH_MM) / count;
  if (bay < MIN_BAY_MM) return [];
  return Array.from({ length: count }, (_, index) => {
    const bayStart = start + POST_WIDTH_MM + index * (bay + POST_WIDTH_MM);
    return { start: bayStart, end: bayStart + bay, isEntrance: false };
  });
}

/**
 * Framsidans fält: ingången i mitten mellan två stolpar och fält på var sida
 * om den. Är framsidan för smal för det blir hela framsidan ingång mellan
 * hörnstolparna. Utan ingång (bredden 0) har framsidan räcke hela vägen, som sidorna.
 */
export function listFrontBays(length: Mm, entranceWidth: Mm): Bay[] {
  if (entranceWidth <= 0) return listBaysBetween(0, length);
  const sideLength = (length - entranceWidth) / 2;
  const left = listBaysBetween(0, sideLength);
  const right = listBaysBetween(length - sideLength, length);
  if (left.length === 0 || right.length === 0) {
    const whole = length - 2 * POST_WIDTH_MM;
    return whole >= MIN_BAY_MM ? [{ start: POST_WIDTH_MM, end: length - POST_WIDTH_MM, isEntrance: true }] : [];
  }
  return [...left, { start: sideLength, end: length - sideLength, isEntrance: true }, ...right];
}

/**
 * Verandans tre sidor: väggarna som en tillbyggnads, med öppningar mellan
 * stolparna ovanför räcket och under bjälken. Varje sida är en del, så att
 * stolpar, räcke, bjälke och gavel bakas i ett stycke. Stolparna mäts från
 * ytterkantens hörn, så att de ser lika breda ut från båda håll fast en av
 * väggarna står mellan den andra.
 */
export function cutVerandaOpenings(walls: readonly PartDraft[], params: VerandaParams): (PartDraft & { holes: Polygon[] })[] {
  const sides = listWallSides(params, true);
  return walls.map((wall) => {
    const side = sides.find((candidate) => candidate.id === wall.id);
    if (!side || !isRailingBelowBeam(params)) return { ...wall, holes: [] };
    const regions = listOpeningRegions(wall, side, params);
    const [largest] = subtractRegions({ outline: wall.outline, holes: [] }, regions).sort((a, b) => Math.abs(signedArea(b.outline)) - Math.abs(signedArea(a.outline)));
    return largest ? { ...wall, outline: largest.outline, holes: largest.holes } : { ...wall, holes: [] };
  });
}

function listOpeningRegions(wall: PartDraft, side: WallSide, params: VerandaParams): Vec2[][] {
  const length = Math.hypot(side.outerEnd.x - side.outerStart.x, side.outerEnd.y - side.outerStart.y);
  const bays = side.id === 'gable-front' ? listFrontBays(length, params.entranceWidth) : listBaysBetween(0, length);
  const toLocalX = locateAlongWall(wall, side, length);
  const top = params.wallHeight - BEAM_HEIGHT_MM;
  return bays.map((bay) => {
    const bottom = bay.isEntrance || params.railingHeight === 0 ? -OPENING_OVERCUT_MM : params.railingHeight;
    const [left, right] = [toLocalX(bay.start), toLocalX(bay.end)].sort((a, b) => a - b) as [Mm, Mm];
    return [vec2(left, bottom), vec2(right, bottom), vec2(right, top), vec2(left, top)];
  });
}

/**
 * Delens x för en punkt på väggens ytterkant, given som avstånd från
 * ytterkantens början. Delen kan vara kortare (står mellan) eller längre
 * (förlängd in över värden) än ytterkanten.
 */
function locateAlongWall(wall: PartDraft, side: WallSide, length: Mm): (distance: Mm) => Mm {
  const origin = transformPoint(wall.transform, vec3(0, 0, 0));
  const axis = transformPoint(wall.transform, vec3(1, 0, 0));
  const along = vec2(axis.x - origin.x, axis.z - origin.z);
  const direction = vec2((side.outerEnd.x - side.outerStart.x) / length, (side.outerEnd.y - side.outerStart.y) / length);
  return (distance) => {
    const point = vec2(side.outerStart.x + direction.x * distance, side.outerStart.y + direction.y * distance);
    return (point.x - origin.x) * along.x + (point.y - origin.z) * along.y;
  };
}
