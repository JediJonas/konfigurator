import { subtractRegions } from '../../../../core/geometry/clipping';
import { clipByHalfPlanes } from '../../../../core/geometry/halfPlane';
import { boundsHeight, boundsOf, boundsWidth } from '../../../../core/geometry/polygon';
import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import { vec2 } from '../../../../core/geometry/vector';
import type { OpeningSize } from './openingShape';
import { MULLION_WIDTH_MM, openingOutline, springHeight } from './openingShape';

/**
 * Mellan sidoljusen och överljuset står en remsa vägg lika bred som spröjsen,
 * utanför dörren. Sidoljusen har lika mycket vägg under sig, så att väggens
 * nederkant är hel bredvid dörren och dörren sitter fast i väggen där.
 */
const LIGHT_BAR_MM = MULLION_WIDTH_MM;
/** Ett ljus som blir smalare eller lägre än remsan skärs inte, t.ex. sidoljusen bredvid en dörr som bara är båge. */
const MIN_LIGHT_SIZE_MM = MULLION_WIDTH_MM;

/**
 * Hela öppningen med ljusen: dörrens form, bredare och högre med ljusen, från
 * sidoljusens underkant.
 */
export function lightsOutline(door: OpeningSize, lightWidth: Mm): Vec2[] {
  const bottom = door.bottom + LIGHT_BAR_MM;
  const top = door.bottom + door.height + lightWidth;
  return openingOutline({ shape: door.shape, width: door.width + 2 * lightWidth, height: top - bottom, bottom });
}

/**
 * Sidoljusen och överljuset runt en dörr som inte öppnas. Dörren skärs inte ut
 * utan är vägg, och ljusen går kant i kant med den, så att dörren syns på
 * ljusens form (ägarens önskan). Sidoljusen går upp till där dörrens båge börjar
 * (överkanten på en fyrkantig dörr) och överljuset ligger över dörren och
 * sidoljusen, med en remsa vägg mot sidoljusen. På en dörr med båge följer överljuset bågen.
 */
export function listDoorLights(door: OpeningSize, lightWidth: Mm): Vec2[][] {
  const outer = lightsOutline(door, lightWidth);
  const doorOutline = openingOutline(door);
  const split = springHeight(door);
  const side = door.width / 2;
  const outerSide = side + lightWidth;
  const left = clipByHalfPlanes(outer, [
    { normal: vec2(1, 0), offset: -side },
    { normal: vec2(0, 1), offset: split },
  ]);
  const right = clipByHalfPlanes(outer, [
    { normal: vec2(-1, 0), offset: -side },
    { normal: vec2(0, 1), offset: split },
  ]);
  const aboveSides = clipByHalfPlanes(outer, [{ normal: vec2(0, -1), offset: -split }]);
  const bars = [-1, 1].map((sign) => rectangle(sign * side, split, sign * outerSide, split + LIGHT_BAR_MM));
  const transom = aboveSides.length >= 3 ? subtractRegions({ outline: aboveSides, holes: [] }, [doorOutline, ...bars]).map((shape) => shape.outline) : [];
  return [left, right, ...transom].filter(isCuttable);
}

/** En rektangel mellan två x och två y, moturs oavsett ordning. */
function rectangle(x1: Mm, y1: Mm, x2: Mm, y2: Mm): Vec2[] {
  const [minX, maxX] = [Math.min(x1, x2), Math.max(x1, x2)];
  return [vec2(minX, y1), vec2(maxX, y1), vec2(maxX, y2), vec2(minX, y2)];
}

function isCuttable(light: Vec2[]): boolean {
  if (light.length < 3) return false;
  const bounds = boundsOf(light);
  return boundsWidth(bounds) >= MIN_LIGHT_SIZE_MM && boundsHeight(bounds) >= MIN_LIGHT_SIZE_MM;
}
