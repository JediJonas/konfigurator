import { overlapArea } from '../../../core/geometry/clipping';
import { transformPoint } from '../../../core/geometry/matrix';
import type { Vec3 } from '../../../core/geometry/vector';
import { dot3, subtract3, vec3 } from '../../../core/geometry/vector';
import type { InteractionConflict, InteractionResolver } from '../../../core/pipeline/interaction';
import type { WorldHalfSpace } from '../../../core/pipeline/partRegions';
import { regionThroughPart } from '../../../core/pipeline/partRegions';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';
import { DOOR_TYPE_ID, floorInFront } from '../objects/openings/door';
import type { DoorParams } from '../objects/openings/door';
import type { StairBox } from '../objects/stairs/stairs';
import { describeStairBox } from '../objects/stairs/stairs';
import type { VerandaParams } from '../objects/veranda/verandaParams';
import { VERANDA_TYPE_ID } from '../objects/veranda/veranda';
import { describeVerandaStairBox } from '../objects/veranda/verandaPlatform';

/** Ett annat objekts del som tar mindre än så av trappan räknas som att den bara nuddar den. */
const CONFLICT_AREA_MM2 = 1;
/** Trappans låda krymps så mycket, så att delar som står kant i kant med den, t.ex. väggen bakom, inte räknas. */
const TOUCH_TOLERANCE_MM = 0.1;

type WorldSpace = Pick<WorldHalfSpace, 'normal' | 'offset'>;

/** Trappans låda och var den står: framkanten i objektets z, där trappan börjar utåt. */
interface PlacedStair {
  box: StairBox;
  frontZ: number;
  messageKey: string;
}

/**
 * Trappan framför en dörr eller en verandas ingång ändrar inga delar. Den
 * krockar med det som står i den på fatet, t.ex. en annan sektion, en
 * skorsten mot väggen eller en annan dörrs trappa i ett inre hörn.
 */
export const stairResolver: InteractionResolver = {
  id: 'gb.stairs',
  affectsSurfaces: false,
  resolve: (_placed, parts) => [...parts],
  listConflicts: (placed) => placed.flatMap((entry) => findStairConflicts(placed, entry)),
};

function findStairConflicts(placed: readonly PlacedInstance[], entry: PlacedInstance): InteractionConflict[] {
  const stair = describeStair(entry);
  if (!stair || stair.box.height <= 0 || stair.box.halfWidth <= 0) return [];
  const body = describeBody(entry, stair);
  const others = placed.filter((other) => other !== entry).flatMap((other) => other.parts);
  const hits = others.some((part) => {
    const region = regionThroughPart(part, body);
    return region.length >= 3 && overlapArea(region, part.outline) > CONFLICT_AREA_MM2;
  });
  return hits ? [{ instanceId: entry.instance.id, messageKey: stair.messageKey }] : [];
}

function describeStair(entry: PlacedInstance): PlacedStair | undefined {
  const { thickness } = entry.context;
  if (entry.instance.type === DOOR_TYPE_ID) {
    const params = entry.params as DoorParams;
    // Bakom en veranda på en upphöjning står dörren på verandans golv och har ingen egen trappa.
    if (floorInFront(params, entry.context) > 0) return undefined;
    const box = describeStairBox({ openingWidth: params.width, stepCount: params.stairSteps, thickness });
    return { box, frontZ: 0, messageKey: 'rule.stairsMeetOther' };
  }
  if (entry.instance.type === VERANDA_TYPE_ID) {
    return { ...describeVerandaStairBox(entry.params as VerandaParams, thickness), messageKey: 'rule.verandaStairsMeetOther' };
  }
  return undefined;
}

/** Trappans låda i objektets koordinater (x längs väggen, y uppåt, z utåt) som halvrum i världen. */
function describeBody(entry: PlacedInstance, { box, frontZ }: PlacedStair): WorldSpace[] {
  const inner = (value: number) => value - TOUCH_TOLERANCE_MM;
  const local: WorldSpace[] = [
    { normal: vec3(1, 0, 0), offset: inner(box.halfWidth) },
    { normal: vec3(-1, 0, 0), offset: inner(box.halfWidth) },
    { normal: vec3(0, 1, 0), offset: inner(box.height) },
    { normal: vec3(0, -1, 0), offset: -TOUCH_TOLERANCE_MM },
    { normal: vec3(0, 0, 1), offset: inner(frontZ + box.depth) },
    { normal: vec3(0, 0, -1), offset: -frontZ - TOUCH_TOLERANCE_MM },
  ];
  return local.map((space) => toWorld(entry, space));
}

function toWorld(entry: PlacedInstance, space: WorldSpace): WorldSpace {
  const origin = transformPoint(entry.matrix, vec3(0, 0, 0));
  const normal: Vec3 = subtract3(transformPoint(entry.matrix, space.normal), origin);
  return { normal, offset: space.offset + dot3(normal, origin) };
}
