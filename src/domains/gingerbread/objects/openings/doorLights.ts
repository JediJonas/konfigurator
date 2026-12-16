import { subtractRegion } from '../../../../core/geometry/clipping';
import type { Mm, Vec2 } from '../../../../core/geometry/vector';
import type { OpeningSize } from './openingShape';
import { openingOutline } from './openingShape';

/**
 * Väggen under fönstren på sidorna, där dörren sitter fast i resten av väggen.
 * Den behöver vara minst 10 mm (ägarens bedömning).
 */
const LIGHT_SILL_MM = 10;

/**
 * Hela öppningen med fönstren: dörrens form, bredare och högre med fönstren,
 * från sidornas underkant.
 */
export function lightsOutline(door: OpeningSize, lightWidth: Mm): Vec2[] {
  const bottom = door.bottom + LIGHT_SILL_MM;
  const top = door.bottom + door.height + lightWidth;
  return openingOutline({ shape: door.shape, width: door.width + 2 * lightWidth, height: top - bottom, bottom });
}

/**
 * Fönstret runt en dörr som inte öppnas: ett enda hål på båda sidor och
 * ovanför, utan skarv mellan sidorna och överkanten (ägarens önskan). Dörren
 * skärs inte ut utan är vägg, och hålet går kant i kant med den, så att dörren
 * syns på hålets form. Dörren sitter fast i väggen bara under sidorna.
 */
export function listDoorLights(door: OpeningSize, lightWidth: Mm): Vec2[][] {
  return subtractRegion({ outline: lightsOutline(door, lightWidth), holes: [] }, openingOutline(door)).map((shape) => shape.outline);
}
