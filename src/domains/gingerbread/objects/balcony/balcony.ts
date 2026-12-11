import { z } from 'zod';
import type { Instance } from '../../../../core/model/design';
import type { ObjectType, RelatedParamsLookup, Socket } from '../../../../core/model/objectType';
import type { Mm } from '../../../../core/geometry/vector';
import { WALL_SURFACE } from '../../socketKinds';
import { CLEARANCE_MM } from '../clearance';
import { eaveHeightOf, OPENING_SIZE_STEP_MM, roundToStep, targetWallId, wallOpeningMountMatrix } from '../openings/wallOpening';
import { MAX_WALL_HEIGHT_MM } from '../sectionParams';
import type { BalconySize } from './balconyParts';
import { balconyWallOutline, buildBalconyParts, describeBalconySurface } from './balconyParts';

export const BALCONY_TYPE_ID = 'gb.balcony';
/** Fönstret som en ny balkong ställs under. Balkongen importerar inte fönstret, som inte behöver veta om den. */
const WINDOW_TYPE_ID = 'gb.window';

const MIN_BALCONY_WIDTH_MM = 30;
const MIN_BALCONY_DEPTH_MM = 15;
/** Golvets lägsta höjd över fatet (ägarens val, förut 10 mm). */
const MIN_FLOOR_HEIGHT_MM = CLEARANCE_MM;
const MIN_RAILING_HEIGHT_MM = 5;
const STANDARD_RAILING_HEIGHT_MM = 25;
/** En ny balkongs golv ligger så högt upp på väggen i förhållande till väggens höjd vid hörnen, när inget fönster finns. */
const PROPOSED_FLOOR_SHARE = 0.6;
/** Storlekarna som föreslås, från den största. */
const PROPOSED_SIZES = [
  { width: 60, depth: 30 },
  { width: 45, depth: 25 },
  { width: 30, depth: 20 },
];
/** Steget mellan golvhöjderna som en ny balkong prövas på när den inte ryms på sin vanliga höjd. */
const FLOOR_SEARCH_STEP_MM = 10;

export const balconyParams = z.object({
  width: z.number().min(MIN_BALCONY_WIDTH_MM).max(400).default(60).meta({ labelKey: 'param.balconyWidth', unit: 'mm', step: 5, isInherited: true }),
  depth: z.number().min(MIN_BALCONY_DEPTH_MM).max(200).default(30).meta({ labelKey: 'param.balconyDepth', unit: 'mm', step: 5, isInherited: true }),
  floorHeight: z
    .number()
    .min(MIN_FLOOR_HEIGHT_MM)
    .max(MAX_WALL_HEIGHT_MM)
    .default(80)
    .meta({ labelKey: 'param.floorHeight', hintKey: 'hint.floorHeight', unit: 'mm', step: 5, isInherited: true }),
  railingHeight: z
    .number()
    .min(MIN_RAILING_HEIGHT_MM)
    .max(100)
    .default(STANDARD_RAILING_HEIGHT_MM)
    .meta({ labelKey: 'param.balconyRailingHeight', hintKey: 'hint.balconyRailingHeight', unit: 'mm', step: 5, isInherited: true }),
});

export type BalconyParams = z.infer<typeof balconyParams>;

/**
 * Balkong (ägarens önskan): ett golv och tre hela sidor på väggen, utan
 * stolpar och stöd (ägarens val). Den sitter i väggytan som ett fönster, med
 * golvets höjd över fatet, och tar inget hål i väggen. Man kan inte bygga på
 * den, så den visas under väggen i panelen. Ett fönster får sitta mellan
 * sidorna ovanför golvet, och en ny balkong ställs under väggens fönster.
 */
export const balconyType: ObjectType<BalconyParams> = {
  id: BALCONY_TYPE_ID,
  labelKey: 'object.balcony',
  params: balconyParams,
  keyboardParams: { lift: 'floorHeight', width: 'width', height: 'railingHeight' },
  instanceIdPrefix: 'B',
  attachesTo: [WALL_SURFACE],
  sockets: () => [],
  parts: (instance: Instance, params, context) => buildBalconyParts(instance.id, sizeOf(params, context.thickness)),
  mountMatrix: () => wallOpeningMountMatrix(),
  socketOutline: (params, context) => balconyWallOutline(sizeOf(params, context.thickness)),
  surfaceAreas: (params, context) => describeBalconySurface(sizeOf(params, context.thickness), targetWallId(context)),
  prefersSizeOverCenter: true,
  // En ny balkong hamnar mitt under ett fönster på väggen, så att man ser ut på den genom fönstret.
  preferredOffsets: (_socket, siblings) => siblings.filter((sibling) => sibling.type === WINDOW_TYPE_ID).map((window) => window.attachment?.u ?? 0),
  paramCandidates: (socket, context, inherited, findRelated) => listBalconyCandidates(socket, context.thickness, inherited, findRelated),
  listOtherPlacements: (socket, params) => listFloorHeights(params, wallTopOf(socket)).slice(1),
};

function sizeOf(params: BalconyParams, thickness: Mm): BalconySize {
  return { ...params, thickness };
}

/**
 * Förslag från den största balkongen till den minsta, varje storlek på alla
 * golvhöjder, närmast först. Golvet föreslås strax under fönstret på
 * sektionen när det finns ett, och så bred att fönstret ryms mellan sidorna,
 * annars en bit upp på väggen. Ärvda värden prövas först.
 */
function listBalconyCandidates(socket: Socket, thickness: Mm, inherited: Record<string, unknown>, findRelated: RelatedParamsLookup): Record<string, unknown>[] {
  const window = findRelated(WINDOW_TYPE_ID);
  const floorHeight = proposeFloorHeight(eaveHeightOf(socket), window, thickness);
  const widthAroundWindow = measureWidthAround(window, thickness);
  const sizes = PROPOSED_SIZES.map((size) => ({
    ...size,
    width: Math.max(size.width, widthAroundWindow),
    floorHeight,
    railingHeight: STANDARD_RAILING_HEIGHT_MM,
  }));
  const candidates = Object.keys(inherited).length > 0 ? [{ ...sizes[0], ...inherited }, ...sizes] : sizes;
  return candidates.flatMap((candidate) => listFloorHeights(candidate, wallTopOf(socket)));
}

/** Golvet en kant under fönstrets underkant, så att fönstret står fritt ovanför golvet, annars en bit upp på väggen. */
function proposeFloorHeight(eaveHeight: Mm, window: Record<string, unknown> | undefined, thickness: Mm): Mm {
  const sill = window?.sillHeight;
  if (typeof sill === 'number' && sill - CLEARANCE_MM >= MIN_FLOOR_HEIGHT_MM + thickness) return sill - CLEARANCE_MM;
  return roundToStep(eaveHeight * PROPOSED_FLOOR_SHARE, MIN_FLOOR_HEIGHT_MM);
}

/** Så bred balkongen behöver vara för att fönstret ska stå fritt mellan sidorna, med kanten runt dem; 0 utan fönster. */
function measureWidthAround(window: Record<string, unknown> | undefined, thickness: Mm): Mm {
  const width = window?.width;
  if (typeof width !== 'number') return 0;
  return Math.ceil((width + 2 * (thickness + CLEARANCE_MM)) / OPENING_SIZE_STEP_MM) * OPENING_SIZE_STEP_MM;
}

/** Förslaget på sin egen golvhöjd först, sedan samma storlek högre och lägre, närmast först. */
function listFloorHeights(candidate: Record<string, unknown>, wallTop: Mm): Record<string, unknown>[] {
  const { floorHeight, railingHeight } = candidate as Pick<BalconyParams, 'floorHeight' | 'railingHeight'>;
  const highest = wallTop - railingHeight;
  const others: Mm[] = [];
  for (let height = MIN_FLOOR_HEIGHT_MM; height <= highest; height += FLOOR_SEARCH_STEP_MM) if (height !== floorHeight) others.push(height);
  others.sort((a, b) => Math.abs(a - floorHeight) - Math.abs(b - floorHeight));
  return [candidate, ...others.map((height) => ({ ...candidate, floorHeight: height }))];
}

/** Väggens högsta punkt i kopplingspunktens yta, t.ex. gavelns topp under nocken. */
function wallTopOf(socket: Socket): Mm {
  return Math.max(0, ...socket.bounds.map((point) => point.y));
}
