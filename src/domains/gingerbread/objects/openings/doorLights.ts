import { subtractRegion } from '../../../../core/geometry/clipping';
import { clipByHalfPlanes } from '../../../../core/geometry/halfPlane';
import { boundsHeight, boundsOf, boundsWidth } from '../../../../core/geometry/polygon';
import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import { vec2 } from '../../../../core/geometry/vector';
import type { OpeningSize } from './openingShape';
import { MULLION_WIDTH_MM, openingOutline, springHeight } from './openingShape';

/**
 * Mellan dörren och ljusen, och mellan sidoljusen och överljuset, står en
 * remsa vägg lika bred som spröjsen. Sidoljusen har lika mycket vägg under sig,
 * så att väggens nederkant är hel bredvid dörren.
 */
const LIGHT_BAR_MM = MULLION_WIDTH_MM;
/** Ett ljus som blir smalare eller lägre än remsan skärs inte, t.ex. sidoljusen bredvid en dörr som bara är båge. */
const MIN_LIGHT_SIZE_MM = MULLION_WIDTH_MM;

/** Så mycket ljusen och remsan innanför dem lägger till på varje sida av dörren och ovanför den. */
export function lightFrameWidth(lightWidth: Mm): Mm {
  return lightWidth + LIGHT_BAR_MM;
}

/**
 * Hela öppningen med ljusen: dörrens form, bredare och högre med ljusen och
 * remsan innanför dem, från sidoljusens underkant.
 */
export function lightsOutline(door: OpeningSize, lightWidth: Mm): Vec2[] {
  const frame = lightFrameWidth(lightWidth);
  const bottom = door.bottom + LIGHT_BAR_MM;
  const top = door.bottom + door.height + frame;
  return openingOutline({ shape: door.shape, width: door.width + 2 * frame, height: top - bottom, bottom });
}

/**
 * Sidoljusen och överljuset runt en dörr som inte öppnas: hela öppningen med
 * dörren och remsan runt den borta. Sidoljusen går upp till där dörrens båge
 * börjar (överkanten på en fyrkantig dörr) och överljuset börjar en remsa
 * ovanför, över hela bredden. På en dörr med båge följer överljuset bågen.
 */
export function listDoorLights(door: OpeningSize, lightWidth: Mm): Vec2[][] {
  const outer = lightsOutline(door, lightWidth);
  const aroundDoor = openingOutline({
    shape: door.shape,
    width: door.width + 2 * LIGHT_BAR_MM,
    height: door.height + 2 * LIGHT_BAR_MM,
    bottom: door.bottom - LIGHT_BAR_MM,
  });
  const split = springHeight(door);
  const side = door.width / 2 + LIGHT_BAR_MM;
  const left = clipByHalfPlanes(outer, [
    { normal: vec2(1, 0), offset: -side },
    { normal: vec2(0, 1), offset: split },
  ]);
  const right = clipByHalfPlanes(outer, [
    { normal: vec2(-1, 0), offset: -side },
    { normal: vec2(0, 1), offset: split },
  ]);
  const aboveSides = clipByHalfPlanes(outer, [{ normal: vec2(0, -1), offset: -(split + LIGHT_BAR_MM) }]);
  const transom = aboveSides.length >= 3 ? subtractRegion({ outline: aboveSides, holes: [] }, aroundDoor).map((shape) => shape.outline) : [];
  return [left, right, ...transom].filter(isCuttable);
}

function isCuttable(light: Vec2[]): boolean {
  if (light.length < 3) return false;
  const bounds = boundsOf(light);
  return boundsWidth(bounds) >= MIN_LIGHT_SIZE_MM && boundsHeight(bounds) >= MIN_LIGHT_SIZE_MM;
}
