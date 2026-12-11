import { z } from 'zod';
import type { ObjectType, Socket, SurfaceArea } from '../../../../core/model/objectType';
import type { Modifier } from '../../../../core/model/modifier';
import { convexHull, growConvexHull } from '../../../../core/geometry/hull';
import type { Mm } from '../../../../core/geometry/vector';
import { ROOF_SURFACE } from '../../socketKinds';
import { CLEARANCE_MM, PROPOSAL_SPACING_MM } from '../clearance';
import type { OpeningSize } from '../openings/openingShape';
import { arePanesBigEnough, listPanes, MULLION_STYLES, openingOutline, toWallPlane, WINDOW_SHAPES, wallRectangle } from '../openings/openingShape';
import { MIN_WINDOW_SIZE_MM, windowOpeningHeight } from '../openings/openingProposal';
import { roundToStep, targetWallId, wallOpeningMountMatrix } from '../openings/wallOpening';

export const ROOF_WINDOW_TYPE_ID = 'gb.roofWindow';

/** Så mycket helt tak som behövs runt ett takfönster, som runt fönster i väggen (`CLEARANCE_MM`). */
export const ROOF_WINDOW_MARGIN_MM = CLEARANCE_MM;

/** Formerna där höjden väljs fritt. Runt och halvmåne får höjden ur bredden. */
const SHAPES_WITH_HEIGHT = ['arch', 'rect', 'slanted', 'pointed', 'triangle'] as const;
/** Formerna som kan vara speglade (Invertera). */
const SHAPES_WITH_INVERT: readonly string[] = ['slanted', 'triangle'];
/** Det största förslaget är så högt, längs lutningen, i förhållande till takfallets längd från takfoten till nocken. */
const PROPOSED_HEIGHT_SHARE = 0.3;
const PROPOSED_WIDTH_PER_HEIGHT = 0.7;
/** Förslagens storlekar i förhållande till det största, från störst till minst. */
const PROPOSAL_SCALES = [1, 0.8, 0.6, 0.45];

/**
 * Takfönstrets mått. Läget längs taket är kopplingspunktens u, och avståndet
 * från takfoten mäts längs lutningen till fönstrets nederkant. Höjden mäts
 * också längs lutningen. Formerna och spröjsen är fönstrets.
 */
export const roofWindowParams = z.object({
  eaveDistance: z
    .number()
    .min(0)
    .max(300)
    .default(40)
    .meta({ labelKey: 'param.roofWindowEaveDistance', hintKey: 'hint.roofWindowEaveDistance', unit: 'mm', step: 5, isInherited: true }),
  width: z.number().min(MIN_WINDOW_SIZE_MM).max(200).default(25).meta({ labelKey: 'param.openingWidth', unit: 'mm', step: 5, isInherited: true }),
  height: z
    .number()
    .min(MIN_WINDOW_SIZE_MM)
    .max(250)
    .default(30)
    .meta({
      labelKey: 'param.openingHeight',
      hintKey: 'hint.roofWindowHeight',
      unit: 'mm',
      step: 5,
      isInherited: true,
      visibleWhen: { shape: SHAPES_WITH_HEIGHT },
    }),
  shape: z
    .enum(WINDOW_SHAPES)
    .default('rect')
    .meta({ labelKey: 'param.openingShape', isInherited: true, optionLabelKeys: Object.fromEntries(WINDOW_SHAPES.map((shape) => [shape, `shape.${shape}`])) }),
  mullions: z
    .enum(MULLION_STYLES)
    .default('none')
    .meta({ labelKey: 'param.mullions', isInherited: true, optionLabelKeys: Object.fromEntries(MULLION_STYLES.map((style) => [style, `mullions.${style}`])) }),
  isInverted: z
    .boolean()
    .default(false)
    .meta({ labelKey: 'param.isInverted', isInherited: true, visibleWhen: { shape: SHAPES_WITH_INVERT } }),
});

export type RoofWindowParams = z.infer<typeof roofWindowParams>;

/**
 * Takfönster (ägarens önskan): ett hål i takfallet, med samma former och spröjs
 * som fönstren i väggarna, men utan luckor. Det ligger i takfallets plan:
 * eget x längs takfoten, y uppför takfallet från takfoten och z utåt, som ett
 * fönster i en vägg där y är uppåt. Spröjsen blir kvar av taket.
 */
export const roofWindowType: ObjectType<RoofWindowParams> = {
  id: ROOF_WINDOW_TYPE_ID,
  labelKey: 'object.roofWindow',
  params: roofWindowParams,
  keyboardParams: { lift: 'eaveDistance', width: 'width', height: 'height' },
  instanceIdPrefix: 'TF',
  attachesTo: [ROOF_SURFACE],
  sockets: () => [],
  parts: () => [],
  modifiers: (_instance, params, context) => buildRoofWindowOpening(params, targetWallId(context)),
  mountMatrix: () => wallOpeningMountMatrix(),
  socketOutline: (params) => wallRectangle(-params.width / 2, params.eaveDistance, params.width / 2, params.eaveDistance + roofWindowSizeOf(params).height),
  surfaceAreas: (params, context) => describeRoofWindowSurface(params, targetWallId(context)),
  prefersSizeOverCenter: true,
  proposalSpacing: PROPOSAL_SPACING_MM,
  isParamsValid: (params) => arePanesBigEnough(roofWindowSizeOf(params), params.mullions),
  paramCandidates: (socket, _context, inherited) => listRoofWindowCandidates(socket, inherited),
};

/** Öppningen i takfallets plan, med höjden ur bredden för runda fönster och halvmånar. */
export function roofWindowSizeOf(params: RoofWindowParams): OpeningSize {
  const isInverted = SHAPES_WITH_INVERT.includes(params.shape) && params.isInverted;
  return {
    shape: params.shape,
    width: params.width,
    height: windowOpeningHeight(params.shape, params.width, params.height),
    bottom: params.eaveDistance,
    isInverted,
  };
}

function buildRoofWindowOpening(params: RoofWindowParams, targetPartId: string | undefined): Modifier[] {
  if (!targetPartId) return [];
  return listPanes(roofWindowSizeOf(params), params.mullions).map((pane) => ({ kind: 'removeRegion', targetPartId, region: toWallPlane(pane) }));
}

/** Kanten runt takfönstret ska vara helt tak och följa fönstrets form, som runt ett fönster i väggen. */
function describeRoofWindowSurface(params: RoofWindowParams, targetPartId: string | undefined): SurfaceArea[] {
  if (!targetPartId) return [];
  const opening = openingOutline(roofWindowSizeOf(params));
  return [{ targetPartId, solidRegion: toWallPlane(growConvexHull(opening, ROOF_WINDOW_MARGIN_MM)), coveredRegion: toWallPlane(convexHull(opening)) }];
}

/**
 * Förslag från takfallets längd från takfoten till nocken: ett fyrkantigt
 * fönster mitt på takfallet, i minskande storlekar. Finns det redan ett
 * takfönster på sektionen prövas dess värden först. Regeln om helt tak runt
 * fönstret väljer bland dem.
 */
function listRoofWindowCandidates(socket: Socket, inherited: Record<string, unknown>): Record<string, unknown>[] {
  const upSlope = Math.max(0, ...socket.bounds.map((point) => point.y));
  const proposals = PROPOSAL_SCALES.map((scale) => {
    const height = roundToStep(upSlope * PROPOSED_HEIGHT_SHARE * scale, MIN_WINDOW_SIZE_MM);
    const width = roundToStep(height * PROPOSED_WIDTH_PER_HEIGHT, MIN_WINDOW_SIZE_MM);
    return { eaveDistance: centeredEaveDistance(upSlope, height), width, height, shape: 'rect', mullions: 'none' };
  });
  if (Object.keys(inherited).length === 0) return proposals;
  return [{ ...proposals[0], ...inherited }, ...proposals.map((proposal) => ({ ...proposal, ...styleOf(inherited) }))];
}

/** Avståndet från takfoten som ställer ett fönster med höjden `height` mitt på takfallet. */
function centeredEaveDistance(upSlope: Mm, height: Mm): Mm {
  return roundToStep((upSlope - height) / 2, ROOF_WINDOW_MARGIN_MM);
}

/** Formen och spröjsen från förra takfönstret, som behålls när dess storlek inte ryms. */
function styleOf(inherited: Record<string, unknown>): Record<string, unknown> {
  const keys = ['shape', 'mullions', 'isInverted'];
  return Object.fromEntries(keys.filter((key) => key in inherited).map((key) => [key, inherited[key]]));
}
