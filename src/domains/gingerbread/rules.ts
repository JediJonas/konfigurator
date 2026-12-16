import type { Rule } from '../../core/rules/rule';
import { EXTENSION_ROOF_TYPES } from './objects/roof/extensionRoofs';
import { DOOR_TYPE_ID } from './objects/openings/door';
import { DORMER_TYPE_ID } from './objects/dormer/dormer';
import { CHIMNEY_TYPE_ID } from './objects/chimney/chimney';
import { ROOF_WINDOW_TYPE_ID } from './objects/roofWindow/roofWindow';
import { WINDOW_TYPE_ID } from './objects/openings/window';
import { SECTION_TYPE_ID } from './objects/section';
import { VERANDA_TYPE_ID } from './objects/veranda/veranda';
import { POST_WIDTH_MM } from './objects/veranda/verandaFrame';
import { BALCONY_TYPE_ID } from './objects/balcony/balcony';
import { GINGERBREAD_DOUGH } from './materials';
import { DORMER_WALL, GROUND, ROOF_SURFACE, WALL_BESIDE, WALL_SURFACE } from './socketKinds';

/** Kopplingsreglerna för pepparkakshus, SPEC.md avsnitt 5. */
export const gingerbreadRules: Rule[] = [
  // Ägarens beslut: fri vinkel i modellen, men bara räta vinklar tills vidare.
  { kind: 'allowedRotations', level: 'error', objectType: SECTION_TYPE_ID, socketKind: GROUND, degrees: [0, 90, 180, 270], messageKey: 'rule.rightAnglesOnly' },
  { kind: 'allowedRotations', level: 'error', objectType: SECTION_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.extensionUpright' },
  { kind: 'allowedRotations', level: 'error', objectType: SECTION_TYPE_ID, socketKind: WALL_BESIDE, degrees: [0], messageKey: 'rule.neighborUpright' },
  { kind: 'withinSocketBounds', level: 'error', objectType: SECTION_TYPE_ID, messageKey: 'rule.extensionFitsWall' },
  { kind: 'validParams', level: 'error', objectType: SECTION_TYPE_ID, messageKey: 'rule.flushNotPossible' },
  {
    kind: 'allowedParamValues',
    level: 'error',
    objectType: SECTION_TYPE_ID,
    socketKind: WALL_SURFACE,
    param: 'roof',
    values: EXTENSION_ROOF_TYPES,
    messageKey: 'rule.noSpireOnExtension',
  },
  { kind: 'noOverlap', level: 'error', objectType: SECTION_TYPE_ID, againstObjectTypes: [VERANDA_TYPE_ID], messageKey: 'rule.sectionsOverlap' },
  // Verandan står mot väggen som en tillbyggnad, men tar inget hål i den; fönster och dörrar får sitta mellan sidorna och under taket.
  { kind: 'allowedRotations', level: 'error', objectType: VERANDA_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.verandaUpright' },
  { kind: 'withinSocketBounds', level: 'error', objectType: VERANDA_TYPE_ID, messageKey: 'rule.verandaFitsWall' },
  { kind: 'noOverlap', level: 'error', objectType: VERANDA_TYPE_ID, againstObjectTypes: [SECTION_TYPE_ID], messageKey: 'rule.verandaOverlaps' },
  { kind: 'onSolidPart', level: 'error', objectType: VERANDA_TYPE_ID, messageKey: 'rule.verandaOnWall' },
  { kind: 'validParams', level: 'error', objectType: VERANDA_TYPE_ID, messageKey: 'rule.verandaRailingTooHigh' },
  // Ingången går högst mellan hörnstolparna (ägarens önskan), så att fältet stannar där.
  {
    kind: 'paramLimit',
    level: 'error',
    objectType: VERANDA_TYPE_ID,
    param: 'entranceWidth',
    maxBelow: { param: 'width', margin: 2 * POST_WIDTH_MM },
    messageKey: 'rule.verandaEntranceTooWide',
  },
  // Balkongen sitter på väggen som ett fönster, utan hål; den behöver hel vägg där golvet och sidorna står mot den.
  { kind: 'allowedRotations', level: 'error', objectType: BALCONY_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.balconyUpright' },
  { kind: 'withinSocketBounds', level: 'error', objectType: BALCONY_TYPE_ID, messageKey: 'rule.balconyFitsWall' },
  { kind: 'onSolidPart', level: 'error', objectType: BALCONY_TYPE_ID, messageKey: 'rule.balconyOnWall' },
  { kind: 'allowedRotations', level: 'error', objectType: WINDOW_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.openingUpright' },
  { kind: 'allowedRotations', level: 'error', objectType: WINDOW_TYPE_ID, socketKind: DORMER_WALL, degrees: [0], messageKey: 'rule.openingUpright' },
  { kind: 'allowedRotations', level: 'error', objectType: DOOR_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.openingUpright' },
  { kind: 'onSolidPart', level: 'error', objectType: WINDOW_TYPE_ID, messageKey: 'rule.windowOnWall' },
  { kind: 'validParams', level: 'error', objectType: WINDOW_TYPE_ID, messageKey: 'rule.windowPanesTooSmall' },
  { kind: 'onSolidPart', level: 'error', objectType: DOOR_TYPE_ID, messageKey: 'rule.doorOnWall' },
  { kind: 'maxCountPerSocket', level: 'error', objectType: DOOR_TYPE_ID, max: 1, messageKey: 'rule.oneDoorPerWall' },
  { kind: 'allowedRotations', level: 'error', objectType: DORMER_TYPE_ID, socketKind: ROOF_SURFACE, degrees: [0], messageKey: 'rule.dormerUpright' },
  { kind: 'onSolidPart', level: 'error', objectType: DORMER_TYPE_ID, messageKey: 'rule.dormerOnRoof' },
  { kind: 'allowedRotations', level: 'error', objectType: CHIMNEY_TYPE_ID, socketKind: ROOF_SURFACE, degrees: [0], messageKey: 'rule.chimneyUpright' },
  { kind: 'onSolidPart', level: 'error', objectType: CHIMNEY_TYPE_ID, messageKey: 'rule.chimneyOnRoof' },
  { kind: 'withinSocketBounds', level: 'error', objectType: CHIMNEY_TYPE_ID, messageKey: 'rule.chimneyWithinWall' },
  { kind: 'allowedRotations', level: 'error', objectType: CHIMNEY_TYPE_ID, socketKind: WALL_SURFACE, degrees: [0], messageKey: 'rule.chimneyUpright' },
  // Mot väggen står skorstenen nedanför takfoten; ett större avstånd flyttar upp den på takfallet ovanför, om det går.
  {
    kind: 'allowedParamValues',
    level: 'error',
    objectType: CHIMNEY_TYPE_ID,
    socketKind: WALL_SURFACE,
    param: 'eaveDistance',
    values: ['0'],
    messageKey: 'rule.chimneyOnWallAtEave',
  },
  // Takfönstret är ett hål i takfallet, som ett fönster i väggen, med helt tak runt sig.
  { kind: 'allowedRotations', level: 'error', objectType: ROOF_WINDOW_TYPE_ID, socketKind: ROOF_SURFACE, degrees: [0], messageKey: 'rule.roofWindowUpright' },
  { kind: 'onSolidPart', level: 'error', objectType: ROOF_WINDOW_TYPE_ID, messageKey: 'rule.roofWindowOnRoof' },
  { kind: 'validParams', level: 'error', objectType: ROOF_WINDOW_TYPE_ID, messageKey: 'rule.windowPanesTooSmall' },
  // Ägarens val: varje bit ska rymmas på plåten, så att den går att baka i ett stycke.
  ...sheetRule(SECTION_TYPE_ID, 'rule.sectionFitsSheet'),
  ...sheetRule(VERANDA_TYPE_ID, 'rule.verandaFitsSheet'),
  ...sheetRule(BALCONY_TYPE_ID, 'rule.balconyFitsSheet'),
  ...sheetRule(DORMER_TYPE_ID, 'rule.dormerFitsSheet'),
  ...sheetRule(CHIMNEY_TYPE_ID, 'rule.chimneyFitsSheet'),
  ...sheetRule(WINDOW_TYPE_ID, 'rule.openingFitsSheet'),
  ...sheetRule(DOOR_TYPE_ID, 'rule.openingFitsSheet'),
];

function sheetRule(objectType: string, messageKey: string): Rule[] {
  return [{ kind: 'fitsOnSheet', level: 'error', objectType, sheet: GINGERBREAD_DOUGH.sheet, messageKey }];
}
