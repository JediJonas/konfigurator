import { multiplyMatrices } from '../../../../core/geometry/matrix';
import type { Mm } from '../../../../core/geometry/vector';
import type { Instance } from '../../../../core/model/design';
import type { Modifier } from '../../../../core/model/modifier';
import type { BuildContext, ObjectType, Socket, SurfaceArea } from '../../../../core/model/objectType';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import { ROOF_SURFACE } from '../../socketKinds';
import { roundToStep } from '../openings/wallOpening';
import { buildRoofParts } from '../roof/roofParts';
import { buildWallParts } from '../sectionWalls';
import type { PartDraft } from '../uprightPart';
import type { DormerParams } from './dormerParams';
import { dormerParams, MIN_DORMER_WALL_HEIGHT_MM, MIN_DORMER_WIDTH_MM } from './dormerParams';
import { DORMER_FRONT_ID, buildDormerSockets } from './dormerSockets';
import { WINDOW_TYPE_ID } from '../openings/window';
import {
  describeDormer,
  DORMER_MARGIN_MM,
  dormerFootprintOnRoof,
  dormerHoleOnRoof,
  dormerMountMatrix,
  dormerNotchOnRoof,
  placeOnHostRoof,
} from './dormerShape';
import { describeWallBelow, isFlushWithWall } from './flushDormer';

export const DORMER_TYPE_ID = 'gb.dormer';

/** Kupans delar heter efter vad de är på kupan, inte efter sektionens väggar. */
const PART_LABEL_KEYS: Record<string, string> = {
  'gable-front': 'part.dormerFront',
  'side-right': 'part.dormerSide',
  'side-left': 'part.dormerSide',
  'roof-right': 'part.dormerRoof',
  'roof-left': 'part.dormerRoof',
  roof: 'part.dormerShedRoof',
  'roof-lower-right': 'part.dormerRoofLower',
  'roof-lower-left': 'part.dormerRoofLower',
  'roof-upper-right': 'part.dormerRoofUpper',
  'roof-upper-left': 'part.dormerRoofUpper',
};

/** Förslagens storlekar i förhållande till den största, från störst till minst. */
const PROPOSAL_SCALES = [1, 0.85, 0.7, 0.55, 0.45];
/** Den största kupan som föreslås är så bred i förhållande till takfallet, och aldrig bredare än `MAX_PROPOSED_WIDTH_MM`. */
const PROPOSED_WIDTH_SHARE = 0.3;
const MAX_PROPOSED_WIDTH_MM = 80;
const PROPOSED_HEIGHT_PER_WIDTH = 0.5;
/** Framväggen föreslås så långt upp på takfallet, i förhållande till takfallets längd, och minst `DORMER_MARGIN_MM`. */
const PROPOSED_EAVE_DISTANCE_SHARE = 0.15;
/** Fälten som ärvs även när förra kupans storlek inte ryms: taktypen, lutningarna, mansardtakets brytpunkt och utsprången. */
const ROOF_KEYS = ['roof', 'roofPitch', 'mansardLowerPitch', 'mansardBreakHeight', 'eaveOverhang', 'gableOverhang'] as const;

/**
 * Takkupa (SPEC.md avsnitt 8): en liten sektion med sadel-, pulpet- eller mansardtak som står på ett
 * takfall. Framväggen och sidorna står upprätt och kapas mot husets takyta,
 * kupans tak läggs ovanpå husets tak i vinkelrännor (`interactions/dormers.ts`)
 * och husets takfall får ett hål innanför kupans väggar.
 */
export const dormerType: ObjectType<DormerParams> = {
  id: DORMER_TYPE_ID,
  labelKey: 'object.dormer',
  params: dormerParams,
  keyboardParams: { lift: 'eaveDistance', width: 'width', height: 'wallHeight' },
  instanceIdPrefix: 'K',
  attachesTo: [ROOF_SURFACE],
  sockets: (instance, params, context) => buildDormerSockets(instance, params, context),
  startsWith: [{ socketId: DORMER_FRONT_ID, objectTypeId: WINDOW_TYPE_ID }],
  parts: (instance, params, context) => buildDormerParts(instance, params, context),
  modifiers: (_instance, params, context) => buildDormerHole(params, context),
  mountMatrix: (params, context) => dormerMountMatrix(params, context),
  surfaceAreas: (params, context) => describeDormerSurface(params, context),
  prefersSizeOverCenter: true,
  // Fönstret i en ny kupa ärver från förra kupans fönster före husets (ägarens önskan).
  inheritsFromSiblings: true,
  paramCandidates: (socket, _context, inherited) => listDormerCandidates(socket, inherited),
};

function buildDormerParts(instance: Instance, params: DormerParams, context: BuildContext): Part[] {
  const shape = describeDormer(params, context, true);
  const drafts: PartDraft[] = [...buildWallParts(shape.section, shape.roofContext, true), ...buildRoofParts(shape.section, shape.roofContext)];
  return drafts.map((draft) => ({
    ...draft,
    id: `${instance.id}/${draft.id}`,
    sourceInstanceId: instance.id,
    labelKey: PART_LABEL_KEYS[draft.id] ?? draft.labelKey,
    transform: multiplyMatrices(shape.sectionToDormer, draft.transform),
    holes: [],
    thickness: context.thickness,
    buildStep: BUILD_STEP.details,
    hasInsideAtZero: true,
  }));
}

function buildDormerHole(params: DormerParams, context: BuildContext): Modifier[] {
  const targetPartId = context.socket?.ownerPartId;
  if (!targetPartId) return [];
  const shape = describeDormer(params, context, false);
  const isFlush = isFlushWithWall(params, context);
  const placed = placeOnHostRoof(shape, isFlush ? dormerNotchOnRoof(params, shape) : dormerHoleOnRoof(params, shape), false);
  // Går kupan över brytlinjen får takfallet ovanför också sin del av hålet. Står den
  // dessutom i liv med väggen går urtaget tvärs över takfallet under, som då blir två bitar.
  return [
    { targetPartId, region: placed.lower, mayDivide: isFlush },
    { targetPartId: shape.surface.upperPartId, region: placed.upper, mayDivide: false },
  ].flatMap(({ targetPartId: target, region, mayDivide }): Modifier[] =>
    target && region.length > 0 ? [{ kind: 'removeRegion', targetPartId: target, region, mayDivide }] : [],
  );
}

/**
 * Kupan ska stå på helt tak med en kant runt sig, och två kupor får inte ta
 * samma yta. I liv med väggen behövs ingen kant framför den, men väggen under den.
 */
function describeDormerSurface(params: DormerParams, context: BuildContext): SurfaceArea[] {
  const targetPartId = context.socket?.ownerPartId;
  if (!targetPartId) return [];
  const shape = describeDormer(params, context, false);
  const frontMargin = isFlushWithWall(params, context) ? 0 : DORMER_MARGIN_MM;
  const solid = placeOnHostRoof(shape, dormerFootprintOnRoof(params, shape, DORMER_MARGIN_MM, frontMargin), true);
  const covered = placeOnHostRoof(shape, dormerFootprintOnRoof(params, shape, 0), true);
  const upperPartId = shape.surface.upperPartId;
  // Går kupan över brytlinjen behöver den helt tak även på takfallet ovanför.
  const upper: SurfaceArea[] =
    upperPartId && solid.upper.length > 0 ? [{ targetPartId: upperPartId, solidRegion: solid.upper, coveredRegion: covered.upper }] : [];
  return [{ targetPartId, solidRegion: solid.lower, coveredRegion: covered.lower }, ...upper, ...describeWallBelow(params, context, shape)];
}

/**
 * Förslag från takfallets storlek: en kupa ungefär en tredjedel så bred som
 * takfallet, en bit upp från takfoten. Finns det redan en kupa på huset prövas
 * dess värden först, och de mindre förslagen får samma tak. Regeln om helt tak
 * runt kupan väljer bland dem.
 */
function listDormerCandidates(socket: Socket, inherited: Record<string, unknown>): Record<string, unknown>[] {
  const alongEave = Math.max(...socket.bounds.map((point) => point.x)) - Math.min(...socket.bounds.map((point) => point.x));
  const upSlope = Math.max(...socket.bounds.map((point) => point.y));
  const largest = Math.min(MAX_PROPOSED_WIDTH_MM, alongEave * PROPOSED_WIDTH_SHARE);
  const eaveDistance = Math.max(DORMER_MARGIN_MM, roundToStep(upSlope * PROPOSED_EAVE_DISTANCE_SHARE, 0));
  const scaled = PROPOSAL_SCALES.map((scale) => {
    const width = roundToStep(largest * scale, MIN_DORMER_WIDTH_MM);
    return { eaveDistance, width, wallHeight: proposedWallHeight(width) };
  });
  if (Object.keys(inherited).length === 0) return scaled;
  const roof = Object.fromEntries(ROOF_KEYS.filter((key) => key in inherited).map((key) => [key, inherited[key]]));
  return [
    { ...scaled[0], ...inherited },
    ...listShrunkInherited(inherited, eaveDistance).map((candidate) => ({ ...candidate, ...roof })),
    ...scaled.map((candidate) => ({ ...candidate, ...roof })),
  ];
}

/**
 * Den ärvda kupan minskad steg för steg med samma form och samma avstånd från takfoten,
 * så att en kupa som inte ryms som förra ändå blir så lik den som möjligt innan förslagen från takfallets storlek prövas.
 */
function listShrunkInherited(inherited: Record<string, unknown>, fallbackEaveDistance: Mm): Record<string, unknown>[] {
  const { width, wallHeight, eaveDistance } = inherited;
  if (typeof width !== 'number' || typeof wallHeight !== 'number') return [];
  return PROPOSAL_SCALES.slice(1).map((scale) => ({
    eaveDistance: typeof eaveDistance === 'number' ? eaveDistance : fallbackEaveDistance,
    width: roundToStep(width * scale, MIN_DORMER_WIDTH_MM),
    wallHeight: roundToStep(wallHeight * scale, MIN_DORMER_WALL_HEIGHT_MM),
  }));
}

function proposedWallHeight(width: Mm): Mm {
  return roundToStep(width * PROPOSED_HEIGHT_PER_WIDTH, MIN_DORMER_WALL_HEIGHT_MM);
}
