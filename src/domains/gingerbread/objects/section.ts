import type { Instance } from '../../../core/model/design';
import type { BuildContext, ObjectType } from '../../../core/model/objectType';
import type { Part } from '../../../core/model/part';
import { GROUND, WALL_BESIDE, WALL_SURFACE } from '../socketKinds';
import { listExtensionCandidates } from './extensionProposal';
import { listNeighborCandidates } from './neighborProposal';
import { inheritSectionParams } from './sectionInheritance';
import { buildRoofParts } from './roof/roofParts';
import { isDepthBuildable, isExtension, isFlushExtension, listHiddenSectionParams, resolveSectionParams, roofContext } from './sectionGeometry';
import type { SectionParams } from './sectionParams';
import { ROOF_GROUP_KEY, sectionParams } from './sectionParams';
import {
  buildOpening,
  buildSectionSockets,
  listWallIdsAboveHost,
  sectionBodyFootprint,
  sectionSocketOutline,
  sectionSocketTopOutline,
  wallMountMatrix,
} from './sectionSockets';
import { buildWallParts, FLUSH_GABLE_ID } from './sectionWalls';
import type { PartDraft } from './uprightPart';

export const SECTION_TYPE_ID = 'gb.section';

/**
 * Sektion: fyra väggar och ett tak av vald taktyp. Koordinater: origo mitt på
 * golvytan, x tvärs över (gavelbredd), y uppåt och z längs huset. Gavlarna
 * står vid z = ±djup/2.
 *
 * Taket byggs av plana takytor som vilar på väggarnas yttre överkant (se
 * `roof/`). Väggarnas överkant följer takets undersida, och hörnen följer
 * hörnregeln i `joints.ts`: väggar med sned överkant går hela vägen ut.
 *
 * Som tillbyggnad står sektionen med bakre änden mot en vägg på en annan
 * sektion. Den har då ingen bakre gavel, tar upp en öppning i värdens vägg,
 * och taket förlängs in över värden så att vinkelrännan kan klippa det
 * (`interactions/valleys.ts`). Med Längd 0 står den i liv med väggen: den
 * har inga långväggar, och gaveln blir en del av värdens vägg.
 *
 * En sektion kan också stå på fatet bredvid en annan sektions vägg, med alla
 * sina väggar. Den får vara högre och bredare än väggen; där väggarna möts
 * behålls den högre väggen och tak kapas mot väggarna (`interactions/neighbors.ts`).
 */
export const sectionType: ObjectType<SectionParams> = {
  id: SECTION_TYPE_ID,
  labelKey: 'object.section',
  params: sectionParams,
  keyboardParams: { width: 'width', height: 'wallHeight' },
  instanceIdPrefix: 'S',
  attachesTo: [GROUND, WALL_SURFACE, WALL_BESIDE],
  sockets: (instance, params, context) => buildSectionSockets(instance, params, context),
  parts: (instance, params, context) =>
    [
      ...buildSectionWalls(params, context),
      ...buildRoofParts(params, roofContext(context, true)).map((draft) => ({ ...draft, paramGroupKey: ROOF_GROUP_KEY })),
    ].map((draft) => sectionPart(instance, context, draft)),
  modifiers: (_instance, params, context) => buildOpening(params, context),
  isParamsValid: (params, context) => isDepthBuildable(params, context),
  resolveParams: resolveSectionParams,
  listHiddenParams: listHiddenSectionParams,
  mountMatrix: (params, context) => wallMountMatrix(params, context),
  footprint: (params, context) => sectionBodyFootprint(params, context),
  socketOutline: (params, context) => sectionSocketOutline(params, context),
  socketTopOutline: (params, context) => sectionSocketTopOutline(params, context),
  // En ny tillbyggnad får förra tillbyggnadens tak, eller husets lite flackare (ägarens önskan).
  adaptParentParams: inheritSectionParams,
  paramCandidates: (socket, context, inherited) =>
    socket.kind === WALL_BESIDE ? listNeighborCandidates(socket, inherited) : listExtensionCandidates(socket, context, inherited),
};

/**
 * Väggarna. I liv med väggen har tillbyggnaden bara sin gavel, som samverkan
 * slår ihop med värdens vägg (`interactions/flushExtensions.ts`).
 */
function buildSectionWalls(params: SectionParams, context: BuildContext): PartDraft[] {
  const walls = buildWallParts(params, roofContext(context, true), isExtension(context), listWallIdsAboveHost(params, context));
  return isFlushExtension(params, context) ? walls.filter((wall) => wall.id === FLUSH_GABLE_ID) : walls;
}

/** Gemensamma fält för alla delar i en sektion. Väggarnas, kanternas och takets insida ligger vid z = 0. */
function sectionPart(instance: Instance, context: BuildContext, draft: PartDraft): Part {
  return { ...draft, id: `${instance.id}/${draft.id}`, sourceInstanceId: instance.id, holes: [], thickness: context.thickness, hasInsideAtZero: true };
}
