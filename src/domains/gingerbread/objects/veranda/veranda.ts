import type { Instance } from '../../../../core/model/design';
import type { BuildContext, ObjectType, Socket } from '../../../../core/model/objectType';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import { WALL_SURFACE } from '../../socketKinds';
import { flattenParentRoof, listExtensionCandidates } from '../extensionProposal';
import { SECTION_TYPE_ID } from '../section';
import { buildRoofParts } from '../roof/roofParts';
import { roofContext } from '../sectionGeometry';
import type { SectionParams } from '../sectionParams';
import { SHED_ROOF_PITCH_DEGREES } from '../sectionParams';
import { listWallIdsAboveHost, sectionBodyFootprint, sectionSocketOutline, sectionSocketTopOutline, wallMountMatrix } from '../sectionSockets';
import { buildWallParts } from '../sectionWalls';
import { cutVerandaOpenings, isRailingBelowBeam } from './verandaFrame';
import type { VerandaParams } from './verandaParams';
import { VERANDA_ROOF_GROUP_KEY, verandaParams } from './verandaParams';
import { buildVerandaPlatform, liftVeranda, verandaFloorHeight } from './verandaPlatform';
import { describeVerandaSurface } from './verandaSurface';

export const VERANDA_TYPE_ID = 'gb.veranda';

/** Verandans sidor heter efter vad de är, inte efter sektionens väggar. */
const PART_LABEL_KEYS: Record<string, string> = {
  'gable-front': 'part.verandaFront',
  'side-right': 'part.verandaSide',
  'side-left': 'part.verandaSide',
};

/** En ny veranda är grundare än en tillbyggnad. Taket ärvs från sektionen; pulpettaket gäller bara om sektionen saknar tak att ärva. */
const VERANDA_PROPOSAL_DEFAULTS = { depth: 50, roof: 'shed', roofPitch: SHED_ROOF_PITCH_DEGREES, eaveOverhang: 5, gableOverhang: 5 } as const;
/** Ryms ingen veranda bakom det som sitter på väggen prövas den så här mycket högre, i så här många steg. */
const RAISE_STEP_MM = 10;
const RAISE_STEPS = 6;
/**
 * Ryms ingen veranda högre heller prövas den sist lägre, ner till minsta
 * höjden (ägarens önskan), så att den kan stå under en rad fönster högt upp
 * på väggen, t.ex. när fönster med luckor står för tätt för sidorna.
 */
const LOWER_STEP_MM = 10;
const VERANDA_MIN_WALL_HEIGHT_MM = verandaParams.shape.wallHeight.unwrap().minValue ?? 0;

/**
 * Veranda (ägarens önskan, SPEC.md avsnitt 8): en tillbyggnad med tre öppna
 * sidor och samma tak som en sektion. Den står på fatet mot en vägg, med
 * vinkelränna mot husets tak som en tillbyggnad, men tar inget hål i väggen,
 * så att man kan sätta fönster och dörrar på väggen bakom den. Sidorna är
 * stolpar med ett räcke emellan och en bjälke under taket (`verandaFrame.ts`).
 * Man kan inte bygga på den: den har inga kopplingspunkter, och visas under väggen i panelen.
 */
export const verandaType: ObjectType<VerandaParams> = {
  id: VERANDA_TYPE_ID,
  labelKey: 'object.veranda',
  params: verandaParams,
  keyboardParams: { width: 'width', height: 'wallHeight' },
  instanceIdPrefix: 'V',
  attachesTo: [WALL_SURFACE],
  sockets: () => [],
  parts: (instance, params, context) => buildVerandaParts(instance, params, context),
  mountMatrix: (params, context) => wallMountMatrix(params, context),
  // Med trappsteg står verandan på en upphöjning, så att taket ligger högre över fatet.
  footprint: (params, context) => sectionBodyFootprint(liftVeranda(params, context.thickness), context),
  socketOutline: (params, context) => sectionSocketOutline(liftVeranda(params, context.thickness), context),
  socketTopOutline: (params, context) => sectionSocketTopOutline(liftVeranda(params, context.thickness), context),
  surfaceAreas: (params, context) => describeVerandaSurface(liftVeranda(params, context.thickness), context),
  isParamsValid: (params) => isRailingBelowBeam(params),
  // Taket ärvs som en tillbyggnads (ägarens önskan): från förra verandan på sektionen, annars sektionens lite flackare.
  inheritsFromParentTypes: [SECTION_TYPE_ID],
  adaptParentParams: ([parent]) => flattenParentRoof(parent?.params ?? {}),
  paramCandidates: (socket, context, inherited) => listVerandaCandidates(socket, context, inherited),
};

/**
 * Förslagen för en tillbyggnad, och sedan samma storlekar högre, så att en ny
 * veranda kan gå över en dörr eller ett fönster som redan sitter på väggen
 * (ägarens önskan) i stället för att hamna bredvid. Sist prövas de lägre, så
 * att den kan stå under fönster högt upp. Regeln om väggen bakom väljer bland dem.
 */
function listVerandaCandidates(socket: Socket, context: BuildContext, inherited: Partial<SectionParams>): Record<string, unknown>[] {
  const base = listExtensionCandidates(socket, context, inherited, VERANDA_PROPOSAL_DEFAULTS);
  const raised = base.flatMap((candidate) =>
    Array.from({ length: RAISE_STEPS }, (_, index) => ({ ...candidate, wallHeight: Number(candidate.wallHeight) + (index + 1) * RAISE_STEP_MM })),
  );
  const lowered = base.flatMap((candidate) => listLowerHeights(Number(candidate.wallHeight)).map((wallHeight) => ({ ...candidate, wallHeight })));
  return [...base, ...raised, ...lowered];
}

/** Höjderna under förslagets, i steg om 10 mm ner till minsta höjden, högst först. */
function listLowerHeights(wallHeight: number): number[] {
  const steps = Math.floor((wallHeight - VERANDA_MIN_WALL_HEIGHT_MM) / LOWER_STEP_MM);
  return Array.from({ length: Math.max(0, steps) }, (_, index) => wallHeight - (index + 1) * LOWER_STEP_MM);
}

/**
 * Sidorna och taket, som en tillbyggnads, och byggs efter husets tak. Med
 * trappsteg går sidorna ner till fatet och bär golvet, och trappan står framför ingången.
 */
function buildVerandaParts(instance: Instance, params: VerandaParams, context: BuildContext): Part[] {
  const lifted = liftVeranda(params, context.thickness);
  const floorHeight = verandaFloorHeight(params, context.thickness);
  const walls = cutVerandaOpenings(buildWallParts(lifted, roofContext(context, true), true, listWallIdsAboveHost(lifted, context)), params, floorHeight);
  const roof = buildRoofParts(lifted, roofContext(context, true)).map((draft) => ({ ...draft, holes: [], paramGroupKey: VERANDA_ROOF_GROUP_KEY }));
  const own: Part[] = [...walls, ...roof].map((draft) => ({
    ...draft,
    id: `${instance.id}/${draft.id}`,
    sourceInstanceId: instance.id,
    labelKey: PART_LABEL_KEYS[draft.id] ?? draft.labelKey,
    thickness: context.thickness,
    buildStep: BUILD_STEP.details,
    hasInsideAtZero: true,
  }));
  return [...own, ...buildVerandaPlatform(instance.id, params, context.thickness)];
}
