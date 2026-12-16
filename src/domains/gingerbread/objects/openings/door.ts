import { z } from 'zod';
import type { Matrix4 } from '../../../../core/geometry/matrix';
import type { Mm, Vec2, Vec3 } from '../../../../core/geometry/vector';
import { degreesToRadians, vec2, vec3 } from '../../../../core/geometry/vector';
import { clipByHalfPlanes } from '../../../../core/geometry/halfPlane';
import type { Modifier } from '../../../../core/model/modifier';
import type { BuildContext, ObjectType, SurfaceArea } from '../../../../core/model/objectType';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import { WALL_SURFACE } from '../../socketKinds';
import { planeMatrix } from '../uprightPart';
import type { OpeningSize } from './openingShape';
import { DOOR_SHAPES, openingOutline, toWallPlane, wallRectangle } from './openingShape';
import { listDoorLights } from './doorLights';
import { eaveHeightOf, OPENING_MARGIN_MM, roundToStep, targetWallId, wallOpeningMountMatrix } from './wallOpening';
import { PROPOSAL_SPACING_MM } from '../clearance';
import { MIN_WINDOW_WIDTH_MM, proposedHeadHeight, windowHeadHeightOf } from './openingProposal';
import { buildStairParts, MAX_STAIR_STEPS, stairHeight } from '../stairs/stairs';
import { verandaParams } from '../veranda/verandaParams';
import { verandaFloorHeight } from '../veranda/verandaPlatform';

export const DOOR_TYPE_ID = 'gb.door';

/**
 * En enkeldörr har ett dörrblad med gångjärnet till vänster (ägarens val),
 * dubbeldörrar två blad och en öppning inget. En dörr med sidoljus och
 * överljus (ägarens önskan) går inte att öppna: den skärs inte ut utan är
 * vägg, och syns på ljusen som går kant i kant med den på båda sidor och ovanför.
 */
const DOOR_KINDS = ['single', 'double', 'opening', 'withLights'] as const;
type HingeSide = 'left' | 'right';
const MIN_DOOR_WIDTH_MM = 20;
const MIN_DOOR_HEIGHT_MM = 30;
/** Dörren står alltid på glänt, så att man ser att den går att öppna (ägarens val). */
const OPEN_ANGLE_DEGREES = 45;
/** Fönstren runt dörren är minst lika breda som andra fönster (ägarens val). */
const MIN_LIGHT_WIDTH_MM = MIN_WINDOW_WIDTH_MM;
const MAX_LIGHT_WIDTH_MM = 50;
/** Så långt utanför väggen ytan att trycka på dörren ligger. */
const PICK_OFFSET_MM = 0.1;

export const doorParams = z.object({
  kind: z
    .enum(DOOR_KINDS)
    .default('single')
    .meta({ labelKey: 'param.doorKind', optionLabelKeys: Object.fromEntries(DOOR_KINDS.map((kind) => [kind, `doorKind.${kind}`])) }),
  width: z.number().min(MIN_DOOR_WIDTH_MM).max(150).default(35).meta({ labelKey: 'param.openingWidth', unit: 'mm', step: 5 }),
  height: z.number().min(MIN_DOOR_HEIGHT_MM).max(250).default(70).meta({ labelKey: 'param.openingHeight', unit: 'mm', step: 5 }),
  shape: z
    .enum(DOOR_SHAPES)
    .default('rect')
    .meta({ labelKey: 'param.openingShape', optionLabelKeys: Object.fromEntries(DOOR_SHAPES.map((shape) => [shape, `shape.${shape}`])) }),
  /** Sidoljusens bredd och överljusets höjd, när dörren har ljus runt sig. */
  lightWidth: z
    .number()
    .min(MIN_LIGHT_WIDTH_MM)
    .max(MAX_LIGHT_WIDTH_MM)
    .default(10)
    .meta({ labelKey: 'param.lightWidth', hintKey: 'hint.lightWidth', unit: 'mm', step: 5, visibleWhen: { kind: ['withLights'] } }),
  /** Trappsteg framför dörren (ägarens önskan); dörren lyfts så att tröskeln ligger i översta stegets höjd. */
  stairSteps: z.number().int().min(0).max(MAX_STAIR_STEPS).default(0).meta({ labelKey: 'param.stairSteps', step: 1 }),
});

export type DoorParams = z.infer<typeof doorParams>;

/**
 * Öppningen går en bit under golvet, så att den skär rent genom väggens
 * nederkant i stället för att lämna en kant som bara nuddar.
 */
const DOOR_OVERCUT_MM = 1;
const PROPOSAL_SCALES = [1, 0.8, 0.6, 0.45];
const PROPOSED_WIDTH_PER_HEIGHT = 0.55;
/** Fönstret som dörren linjerar med heter så i domänen. Dörren kan inte importera fönstret, som importerar dörren. */
const WINDOW_TYPE_ID = 'gb.window';
/** Verandan som en ny dörr ställs mitt bakom, och vars golv dörren lyfts till. */
const VERANDA_TYPE_ID = 'gb.veranda';

/**
 * Dörr: en öppning från golvet och ett dörrblad med samma form, som står på
 * glänt utåt. Dörrbladet kan skäras ur biten som blir över när öppningen tas upp.
 * En dubbeldörr har två blad, varsin halva av öppningen med gångjärnen i
 * öppningens kanter. En öppning är samma hål utan dörrblad.
 */
export const doorType: ObjectType<DoorParams> = {
  id: DOOR_TYPE_ID,
  labelKey: 'object.door',
  params: doorParams,
  keyboardParams: { width: 'width', height: 'height' },
  instanceIdPrefix: 'D',
  attachesTo: [WALL_SURFACE],
  sockets: () => [],
  // Dörren bakom en veranda på en upphöjning lyfts till verandans golv (ägarens önskan).
  readsSiblings: true,
  parts: (instance, params, context) => [
    ...(floorInFront(params, context) > 0 ? [] : buildStairParts(instance.id, stairSizeOf(params, context.thickness))),
    ...buildDoorLeaves(instance.id, params, thresholdHeight(params, context), context.thickness),
  ],
  modifiers: (_instance, params, context) => buildDoorOpening(params, thresholdHeight(params, context), targetWallId(context)),
  mountMatrix: () => wallOpeningMountMatrix(),
  socketOutline: (params, context) =>
    wallRectangle(-outerHalfWidth(params), 0, outerHalfWidth(params), thresholdHeight(params, context) + params.height + lightsAround(params)),
  surfaceAreas: (params, context) => describeDoorSurface(params, thresholdHeight(params, context), targetWallId(context)),
  // Dörren med fönster runtom är vägg, men ett tryck på den väljer dörren som ett tryck på fönstren (ägarens önskan).
  pickRegions: (params, context) => (params.kind === 'withLights' ? [doorPickRegion(params, thresholdHeight(params, context))] : []),
  prefersSizeOverCenter: true,
  proposalSpacing: PROPOSAL_SPACING_MM,
  // En ny dörr hamnar mitt bakom en veranda på väggen, rakt bakom ingången (ägarens önskan).
  preferredOffsets: (_socket, siblings) => siblings.filter((sibling) => sibling.type === VERANDA_TYPE_ID).map((veranda) => veranda.attachment?.u ?? 0),
  paramCandidates: (socket, _context, _inherited, findRelated) => listDoorCandidates(eaveHeightOf(socket), windowHeadOf(findRelated(WINDOW_TYPE_ID))),
};

/**
 * Tröskelns höjd över golvet: golvet på verandan framför dörren när den står
 * på en upphöjning, annars översta trappstegets ovansida, eller golvet utan trappa.
 */
function thresholdHeight(params: DoorParams, context: BuildContext): Mm {
  const floor = floorInFront(params, context);
  return floor > 0 ? floor : stairHeight(params.stairSteps, context.thickness);
}

/**
 * Golvets höjd på en veranda som står framför dörren, där dörren ligger
 * mellan verandans sidor, eller 0. Dörrens egen trappa byggs inte då.
 */
export function floorInFront(params: DoorParams, context: BuildContext): Mm {
  const doorU = context.attachment?.u ?? 0;
  const half = outerHalfWidth(params);
  const floors = (context.siblings ?? []).map((sibling) => {
    if (sibling.type !== VERANDA_TYPE_ID) return 0;
    const parsed = verandaParams.safeParse(sibling.params);
    if (!parsed.success) return 0;
    const innerHalf = parsed.data.width / 2 - context.thickness;
    const verandaU = sibling.attachment?.u ?? 0;
    const isBetweenSides = doorU + half > verandaU - innerHalf && doorU - half < verandaU + innerHalf;
    return isBetweenSides ? verandaFloorHeight(parsed.data, context.thickness) : 0;
  });
  return Math.max(0, ...floors);
}

/** Dörrens överkant över golvet, med trappan under den och överljuset ovanför. */
export function doorHeadHeight(params: Pick<DoorParams, 'height' | 'stairSteps'> & Partial<Pick<DoorParams, 'kind' | 'lightWidth'>>, thickness: Mm): Mm {
  return stairHeight(params.stairSteps ?? 0, thickness) + params.height + lightsAround(params);
}

/** Så mycket ljusen lägger till runt dörren på varje sida och ovanför, 0 utan ljus. */
function lightsAround(params: Partial<Pick<DoorParams, 'kind' | 'lightWidth'>>): Mm {
  return params.kind === 'withLights' ? (params.lightWidth ?? MIN_LIGHT_WIDTH_MM) : 0;
}

/** Halva bredden av hela öppningen, med sidoljusen. */
function outerHalfWidth(params: DoorParams): Mm {
  return params.width / 2 + lightsAround(params);
}

/**
 * Dörren som inte skärs ut, en aning utanför väggens utsida, så att ett tryck
 * träffar ytan och inte väggen bakom.
 */
function doorPickRegion(params: DoorParams, threshold: Mm): Vec3[] {
  return openingOutline(doorSizeOf(params, threshold)).map((point) => vec3(point.x, point.y, PICK_OFFSET_MM));
}

function doorSizeOf(params: DoorParams, threshold: Mm): OpeningSize {
  return { shape: params.shape, width: params.width, height: params.height, bottom: threshold };
}

function stairSizeOf(params: DoorParams, thickness: Mm) {
  return { openingWidth: params.width, stepCount: params.stairSteps, thickness };
}

/**
 * Öppningen går från golvet, eller från tröskeln när dörren har trappa. Väggen
 * under tröskeln blir kvar och trappan står framför den.
 */
function buildDoorOpening(params: DoorParams, threshold: Mm, targetPartId: string | undefined): Modifier[] {
  if (!targetPartId) return [];
  const bottom = threshold > 0 ? threshold : -DOOR_OVERCUT_MM;
  // Dörren med ljus skärs inte ut; bara ljusen runt den.
  const regions =
    params.kind === 'withLights'
      ? listDoorLights(doorSizeOf(params, threshold), params.lightWidth)
      : [openingOutline({ shape: params.shape, width: params.width, height: threshold + params.height - bottom, bottom })];
  return regions.map((region) => ({ kind: 'removeRegion', targetPartId, region: toWallPlane(region) }));
}

/** Kanten runt dörren och ljusen ska vara hel vägg; nertill går den till golvet. */
function describeDoorSurface(params: DoorParams, threshold: Mm, targetPartId: string | undefined): SurfaceArea[] {
  if (!targetPartId) return [];
  const half = outerHalfWidth(params);
  const top = threshold + params.height + lightsAround(params);
  return [
    {
      targetPartId,
      solidRegion: wallRectangle(-half - OPENING_MARGIN_MM, 0, half + OPENING_MARGIN_MM, top + OPENING_MARGIN_MM),
      coveredRegion: wallRectangle(-half, threshold, half, top),
    },
  ];
}

function buildDoorLeaves(instanceId: string, params: DoorParams, threshold: Mm, thickness: Mm): Part[] {
  const opening = openingOutline(doorSizeOf(params, threshold));
  const edge = params.width / 2;
  const leafOf = (id: string, outline: Vec2[], hinge: HingeSide): Part =>
    buildDoorLeaf(
      instanceId,
      { id, outline: leafFromHinge(outline, hinge, edge), hinge, hingeX: hinge === 'left' ? -edge : edge, angle: OPEN_ANGLE_DEGREES },
      thickness,
    );
  if (params.kind === 'opening' || params.kind === 'withLights') return [];
  if (params.kind === 'single') return [leafOf(`${instanceId}/leaf`, opening, 'left')];
  const [left, right] = splitInHalves(opening);
  return [leafOf(`${instanceId}/leaf-left`, left, 'left'), leafOf(`${instanceId}/leaf-right`, right, 'right')];
}

/** Öppningens vänstra och högra halva, delade mitt i. */
function splitInHalves(opening: Vec2[]): [Vec2[], Vec2[]] {
  return [clipByHalfPlanes(opening, [{ normal: vec2(1, 0), offset: 0 }]), clipByHalfPlanes(opening, [{ normal: vec2(-1, 0), offset: 0 }])];
}

/**
 * Bladets kontur med x från gångjärnet: med gångjärnet till vänster flyttad dit,
 * med det till höger speglad, så att x alltid växer bort från gångjärnet.
 */
function leafFromHinge(outline: Vec2[], hinge: HingeSide, edge: Mm): Vec2[] {
  if (hinge === 'left') return outline.map((point) => vec2(point.x + edge, point.y));
  return outline.map((point) => vec2(edge - point.x, point.y)).reverse();
}

interface DoorLeaf {
  id: string;
  /** Bladets kontur med x från gångjärnet. */
  outline: Vec2[];
  hinge: HingeSide;
  /** Gångjärnets läge längs väggen, i öppningens kant. */
  hingeX: Mm;
  angle: number;
}

/**
 * Dörrbladet har öppningens form och sitter i väggens tjocklek när det är
 * stängt. Det vrids utåt runt gångjärnet, som sitter i öppningens kant på väggens utsida.
 */
function buildDoorLeaf(instanceId: string, leaf: DoorLeaf, thickness: Mm): Part {
  return {
    id: leaf.id,
    sourceInstanceId: instanceId,
    labelKey: 'part.doorLeaf',
    outline: leaf.outline,
    holes: [],
    thickness,
    transform: doorLeafTransform(leaf, thickness),
    buildStep: BUILD_STEP.details,
    hasSeparateEdgeBead: true,
    // Bladet med gångjärnet till höger är spegelvänt, så dess utsida är baksidan.
    isEdgeBeadOnBack: leaf.hinge === 'right',
  };
}

/**
 * Bladets x går från gångjärnet ut mot den andra kanten. Med gångjärnet till
 * vänster ligger tjockleken innanför bladets plan och med det till höger utanför,
 * så att bladet i båda fallen fyller öppningen när det är stängt.
 */
function doorLeafTransform({ hinge, hingeX, angle: angleDegrees }: DoorLeaf, thickness: Mm): Matrix4 {
  const angle = degreesToRadians(angleDegrees);
  const up = vec3(0, 1, 0);
  if (hinge === 'left') {
    const along = vec3(Math.cos(angle), 0, Math.sin(angle));
    const normal = vec3(-Math.sin(angle), 0, Math.cos(angle));
    return planeMatrix(along, up, vec3(hingeX - thickness * normal.x, 0, -thickness * normal.z));
  }
  const along = vec3(-Math.cos(angle), 0, Math.sin(angle));
  return planeMatrix(along, up, vec3(hingeX, 0, 0));
}

/**
 * Förslag från den största dörren till den minsta. Den största slutar i samma
 * höjd som fönstrens överkant (ägarens önskan): fönstret som sektionen redan har,
 * eller annars fönstret som skulle föreslås på väggen.
 */
function listDoorCandidates(eaveHeight: Mm, windowHead: Mm | undefined): Record<string, unknown>[] {
  const largestHeight = windowHead ?? proposedHeadHeight(eaveHeight);
  return PROPOSAL_SCALES.map((scale) => {
    const height = roundToStep(largestHeight * scale, MIN_DOOR_HEIGHT_MM);
    const width = roundToStep(height * PROPOSED_WIDTH_PER_HEIGHT, MIN_DOOR_WIDTH_MM);
    return { kind: 'single', width, height, shape: 'rect', stairSteps: 0 };
  });
}

function windowHeadOf(windowParams: Record<string, unknown> | undefined): Mm | undefined {
  return windowParams ? windowHeadHeightOf(windowParams) : undefined;
}
