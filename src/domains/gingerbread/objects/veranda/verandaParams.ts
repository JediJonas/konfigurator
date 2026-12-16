import { z } from 'zod';
import { MAX_STAIR_STEPS } from '../stairs/stairs';
import { ROOF_VALUES_WHEN_CHOSEN, SHED_ROOF_PITCH_DEGREES, SLOPED_ROOFS, sectionParams } from '../sectionParams';

/** Verandans tak har en egen grupp, så att den inte blandas ihop med husets tak som den står under. */
export const VERANDA_ROOF_GROUP_KEY = 'group.verandaRoof';
/** Verandans tak ärvs från förra verandan på sektionen, annars från sektionen, som en tillbyggnads. */
const roofField = { groupKey: VERANDA_ROOF_GROUP_KEY, isInherited: true } as const;

/** Samma taktyper som en tillbyggnad (ägarens önskan): allt utom tornspirorna, som bara står på fatet. */
export const VERANDA_ROOF_TYPES = ['gable', 'shed', 'hip', 'mansard', 'flat'] as const;
/** Tak med gavlar eller sidor där takutsprånget vid gaveln gäller, som för sektionen. */
const ROOFS_WITH_GABLE_OVERHANG = ['gable', 'shed', 'mansard'];

/** Räcket mellan stolparna (ägarens val: ett fält). 0 betyder inget räcke, bara stolpar. */
export const STANDARD_RAILING_HEIGHT_MM = 25;
const MAX_RAILING_HEIGHT_MM = 100;
/** Ingången mitt på framsidan, där räcket är öppet ner till golvet (ägarens val: ett fält). 0 betyder ingen ingång. */
export const STANDARD_ENTRANCE_WIDTH_MM = 30;
/** Verandan får vara smalare än en sektion (ägarens önskan), så att den ryms på smala väggar. */
export const VERANDA_MIN_WIDTH_MM = 50;
/** Verandans takutsprång från början; mindre än husets, eftersom verandan är liten. */
const STANDARD_VERANDA_OVERHANG_MM = 5;

const shape = sectionParams.shape;

/** Sektionens fält med ett annat standardvärde och mer i beskrivningen, t.ex. verandans takgrupp. */
function withDefault(field: z.ZodDefault<z.ZodNumber>, value: number, extra: Record<string, unknown> = {}) {
  return field
    .unwrap()
    .default(value)
    .meta({ ...field.meta(), ...extra });
}

/**
 * Verandans mått: som en tillbyggnads (bredd, längd ut från väggen och höjd
 * till takfoten) och samma tak, men med räckets höjd. Sidorna är öppna mellan
 * stolparna (`verandaFrame.ts`). Pulpettak från början, som ett skjul mot huset.
 */
export const verandaParams = z.object({
  width: z
    .number()
    .min(VERANDA_MIN_WIDTH_MM)
    .max(shape.width.unwrap().maxValue ?? 400)
    .default(100)
    .meta({ ...shape.width.meta() }),
  // Djup ut från väggen, som balkongens (ägarens val); sektionens fält heter Längd.
  // Verandan har inga väggar som tar upp djupet, så det står bland dess egna fält.
  depth: withDefault(shape.depth, 50, { labelKey: 'param.verandaDepth', isShownAtPart: false }),
  wallHeight: withDefault(shape.wallHeight, 60),
  // Räcket står direkt efter måtten och före taket, som hör till en egen grupp.
  railingHeight: z
    .number()
    .min(0)
    .max(MAX_RAILING_HEIGHT_MM)
    .default(STANDARD_RAILING_HEIGHT_MM)
    .meta({ labelKey: 'param.railingHeight', unit: 'mm', step: 5 }),
  entranceWidth: z
    .number()
    .min(0)
    .max(shape.width.unwrap().maxValue ?? 400)
    .default(STANDARD_ENTRANCE_WIDTH_MM)
    .meta({ labelKey: 'param.entranceWidth', unit: 'mm', step: 5 }),
  // Trappsteg framför ingången (ägarens önskan); verandan står då på en upphöjning lika hög som trappan.
  stairSteps: z.number().int().min(0).max(MAX_STAIR_STEPS).default(0).meta({ labelKey: 'param.stairSteps', hintKey: 'hint.verandaStairSteps', step: 1 }),
  roof: z
    .enum(VERANDA_ROOF_TYPES)
    .default('shed')
    .meta({
      labelKey: 'param.roof',
      optionLabelKeys: Object.fromEntries(VERANDA_ROOF_TYPES.map((roof) => [roof, `roof.${roof}`])),
      valuesWhenChosen: ROOF_VALUES_WHEN_CHOSEN,
      ...roofField,
    }),
  isRoofTurned: z
    .boolean()
    .default(false)
    .meta({ labelKey: 'param.isRoofTurned', visibleWhen: { roof: SLOPED_ROOFS }, ...roofField }),
  roofPitch: withDefault(shape.roofPitch, SHED_ROOF_PITCH_DEGREES, roofField),
  mansardLowerPitch: withDefault(shape.mansardLowerPitch, 70, roofField),
  mansardBreakHeight: withDefault(shape.mansardBreakHeight, 40, roofField),
  // Tornspiran går inte att välja, men fältet behövs för att taket räknas med sektionens kod.
  spirePitch: withDefault(shape.spirePitch, 70, roofField),
  rimHeight: withDefault(shape.rimHeight, 15, roofField),
  eaveOverhang: withDefault(shape.eaveOverhang, STANDARD_VERANDA_OVERHANG_MM, roofField),
  gableOverhang: withDefault(shape.gableOverhang, STANDARD_VERANDA_OVERHANG_MM, { visibleWhen: { roof: ROOFS_WITH_GABLE_OVERHANG }, ...roofField }),
});

export type VerandaParams = z.infer<typeof verandaParams>;
