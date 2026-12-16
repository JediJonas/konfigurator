import { subtractRegion } from '../../../../core/geometry/clipping';
import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import type { OpeningSize } from './openingShape';
import { openingOutline } from './openingShape';

/**
 * Väggen under fönstren på sidorna, räknat från golvet. Den behöver vara
 * minst 10 mm (ägarens bedömning).
 */
const LIGHT_SILL_MM = 10;

/**
 * Fönstren på sidorna börjar minst 10 mm över golvet, så att det alltid står
 * så mycket vägg under dem (ägarens önskan). Står dörren högre, t.ex. ovanför
 * en trappa eller på en veranda med trappa, sitter den fast i väggen under sig
 * och fönstren går ner till dörrens nederkant.
 */
function lightsBottom(door: OpeningSize): Mm {
  return Math.max(door.bottom, LIGHT_SILL_MM);
}

/**
 * Hela öppningen med fönstren: dörrens form, bredare och högre med fönstren,
 * från sidornas underkant.
 */
export function lightsOutline(door: OpeningSize, lightWidth: Mm): Vec2[] {
  const bottom = lightsBottom(door);
  const top = door.bottom + door.height + lightWidth;
  return openingOutline({ shape: door.shape, width: door.width + 2 * lightWidth, height: top - bottom, bottom });
}

/**
 * Fönstret runt en dörr som inte öppnas: ett enda hål på båda sidor och
 * ovanför, utan skarv mellan sidorna och överkanten (ägarens önskan). Dörren
 * skärs inte ut utan är vägg, och hålet går kant i kant med den, så att dörren
 * syns på hålets form. Dörren sitter fast i väggen bara nertill.
 */
export function listDoorLights(door: OpeningSize, lightWidth: Mm): Vec2[][] {
  return subtractRegion({ outline: lightsOutline(door, lightWidth), holes: [] }, openingOutline(door)).map((shape) => shape.outline);
}
