import { overlapArea } from '../../../core/geometry/clipping';
import { transformPoint } from '../../../core/geometry/matrix';
import type { Vec3 } from '../../../core/geometry/vector';
import { dot3, subtract3, vec3 } from '../../../core/geometry/vector';
import type { InteractionConflict, InteractionResolver } from '../../../core/pipeline/interaction';
import type { WorldHalfSpace } from '../../../core/pipeline/partRegions';
import { regionThroughPart } from '../../../core/pipeline/partRegions';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';
import { DOOR_TYPE_ID } from '../objects/openings/door';
import type { DoorParams } from '../objects/openings/door';
import { describeStairBox } from '../objects/stairs/stairs';

/** Ett annat objekts del som tar mindre än så av trappan räknas som att den bara nuddar den. */
const CONFLICT_AREA_MM2 = 1;
/** Trappans låda krymps så mycket, så att delar som står kant i kant med den, t.ex. väggen bakom, inte räknas. */
const TOUCH_TOLERANCE_MM = 0.1;

type WorldSpace = Pick<WorldHalfSpace, 'normal' | 'offset'>;

/**
 * Trappan framför en dörr ändrar inga delar. Den krockar med det som står i
 * den på fatet, t.ex. en annan sektion, en skorsten mot väggen eller en annan
 * dörrs trappa i ett inre hörn.
 */
export const stairResolver: InteractionResolver = {
  id: 'gb.stairs',
  affectsSurfaces: false,
  resolve: (_placed, parts) => [...parts],
  listConflicts: (placed) => placed.flatMap((entry) => findStairConflicts(placed, entry)),
};

function findStairConflicts(placed: readonly PlacedInstance[], entry: PlacedInstance): InteractionConflict[] {
  if (entry.instance.type !== DOOR_TYPE_ID) return [];
  const params = entry.params as DoorParams;
  if (!params.stairSteps) return [];
  const body = describeBody(entry, params);
  const others = placed.filter((other) => other !== entry).flatMap((other) => other.parts);
  const hits = others.some((part) => {
    const region = regionThroughPart(part, body);
    return region.length >= 3 && overlapArea(region, part.outline) > CONFLICT_AREA_MM2;
  });
  return hits ? [{ instanceId: entry.instance.id, messageKey: 'rule.stairsMeetOther' }] : [];
}

/** Trappans låda i dörrens koordinater (x längs väggen, y uppåt, z utåt) som halvrum i världen. */
function describeBody(entry: PlacedInstance, params: DoorParams): WorldSpace[] {
  const box = describeStairBox({ openingWidth: params.width, stepCount: params.stairSteps, thickness: entry.context.thickness });
  const inner = (value: number) => value - TOUCH_TOLERANCE_MM;
  const local: WorldSpace[] = [
    { normal: vec3(1, 0, 0), offset: inner(box.halfWidth) },
    { normal: vec3(-1, 0, 0), offset: inner(box.halfWidth) },
    { normal: vec3(0, 1, 0), offset: inner(box.height) },
    { normal: vec3(0, -1, 0), offset: -TOUCH_TOLERANCE_MM },
    { normal: vec3(0, 0, 1), offset: inner(box.depth) },
    { normal: vec3(0, 0, -1), offset: -TOUCH_TOLERANCE_MM },
  ];
  return local.map((space) => toWorld(entry, space));
}

function toWorld(entry: PlacedInstance, space: WorldSpace): WorldSpace {
  const origin = transformPoint(entry.matrix, vec3(0, 0, 0));
  const normal: Vec3 = subtract3(transformPoint(entry.matrix, space.normal), origin);
  return { normal, offset: space.offset + dot3(normal, origin) };
}
