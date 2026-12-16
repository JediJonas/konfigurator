import type { EdgeBead, Material } from '../../core/model/domain';
import { MULLION_WIDTH_MM } from './objects/openings/openingShape';
import { DOUGH_RECIPE, ICING_RECIPE } from './recipe';

export const GINGERBREAD_DOUGH: Material = {
  id: 'gb.dough',
  labelKey: 'material.dough',
  thickness: 4,
  sheet: { width: 400, height: 300 },
  color: '#a8652f',
  recipe: DOUGH_RECIPE,
};

/** Mer än spröjsens bredd, så att hålen på var sin sida om en spröjs får en gemensam rand. */
const ICING_MERGE_DISTANCE_MM = MULLION_WIDTH_MM + 2;

/**
 * Fönster och dörrar med mer än 5 mm vägg mellan sig får var sin kristyr
 * (ägarens önskan). Lika med spröjsens bredd, så att rutorna på var sin sida
 * om en spröjs ändå får en gemensam.
 */
const ICING_MAX_HOLE_GAP_MM = MULLION_WIDTH_MM;

/** Topparna på kristyren, t.ex. taknocken, rundas lite (ägarens önskan). */
const ICING_CORNER_RADIUS_MM = 6;

/** Kristyr som spritsas längs ytterkanterna; visas bara i 3D-vyn. */
export const ICING: EdgeBead = {
  labelKey: 'setting.icing',
  color: '#fbfaf6',
  radius: 1.6,
  mergeDistance: ICING_MERGE_DISTANCE_MM,
  maxHoleGap: ICING_MAX_HOLE_GAP_MM,
  cornerRadius: ICING_CORNER_RADIUS_MM,
  recipe: ICING_RECIPE,
};
