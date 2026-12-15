import { z } from 'zod';

/** Taktyperna i SPEC.md avsnitt 8. Tornspiran finns med fyra och åtta sidor. */
export const ROOF_TYPES = ['gable', 'shed', 'hip', 'mansard', 'flat', 'spire4', 'spire8'] as const;
export type RoofType = (typeof ROOF_TYPES)[number];

export const SPIRES: readonly RoofType[] = ['spire4', 'spire8'];
/** Tak med lutning (`roofPitch`). */
export const SLOPED_ROOFS: readonly RoofType[] = ['gable', 'shed', 'hip', 'mansard'];
/** Tak med gavlar eller sidor där takutsprånget vid gaveln gäller. */
const ROOFS_WITH_GABLE_OVERHANG: readonly RoofType[] = ['gable', 'shed', 'mansard'];

/** Standardlutningen för sadeltak, valmat tak och mansardtakets övre takfall; schemats standardvärde. */
export const STANDARD_ROOF_PITCH_DEGREES = 45;
/** Lutningen ett pulpettak får när man väljer det (ägarens val); sadeltakets 45° blir för brant. */
export const SHED_ROOF_PITCH_DEGREES = 15;
/** Standardlutningen för tornspirorna; schemats standardvärde. */
export const STANDARD_SPIRE_PITCH_DEGREES = 70;
/**
 * Lutningen som sätts när man väljer en taktyp (ägarens val): varje taktyp får
 * sin egen, så att t.ex. ett sadeltak inte behåller pulpettakets 15°.
 * Tornspirorna har ett eget fält, `spirePitch`. Platt tak sätter inget.
 */
export const ROOF_VALUES_WHEN_CHOSEN = {
  gable: { roofPitch: STANDARD_ROOF_PITCH_DEGREES },
  shed: { roofPitch: SHED_ROOF_PITCH_DEGREES },
  hip: { roofPitch: STANDARD_ROOF_PITCH_DEGREES },
  mansard: { roofPitch: STANDARD_ROOF_PITCH_DEGREES },
  spire4: { spirePitch: STANDARD_SPIRE_PITCH_DEGREES },
  spire8: { spirePitch: STANDARD_SPIRE_PITCH_DEGREES },
} as const;

/** Fältgruppen för taket; takets delar pekar på den. */
export const ROOF_GROUP_KEY = 'group.roof';
const roofField = { groupKey: ROOF_GROUP_KEY, isInherited: true } as const;

/**
 * Plåtens långsida. En vägg kan vara så hög när den är högst plåtens kortsida
 * lång; regeln om plåten (`fitsOnSheet`) stoppar det som ändå inte ryms.
 */
export const MAX_WALL_HEIGHT_MM = 400;

/**
 * Minsta djup för en sektion (ägarens önskan: kortare tillbyggnader än 60 mm).
 * Ägaren vill kunna ha 1 cm breda sidoväggar, så Längd går ner till 10 mm.
 * Långväggarna blir då 6 mm på en tillbyggnad och 2 mm mellan två gavlar.
 * Under ungefär 12 mm slås kristyrens kanter i väggarnas ändar ihop
 * (`ICING_MERGE_DISTANCE_MM`).
 */
export const MIN_SECTION_DEPTH_MM = 10;

/**
 * En tillbyggnad i liv med väggen (kryssrutan `isFlush`, ägarens önskan)
 * byggs med den här längden: den har inga långväggar, dess gavel blir en del
 * av värdens vägg och taket sitter kvar, som en frontespis.
 */
export const FLUSH_DEPTH_MM = 0;

export const sectionParams = z.object({
  width: z.number().min(60).max(400).default(140).meta({ labelKey: 'param.width', unit: 'mm', step: 5 }),
  // Längd står bara på långväggarna, så att den inte dyker upp på sektionen när långväggarna är dolda i liv med väggen.
  depth: z.number().min(MIN_SECTION_DEPTH_MM).max(400).default(180).meta({ labelKey: 'param.depth', unit: 'mm', step: 5, isShownAtPart: true }),
  // Bara på en tillbyggnads gavel, där det går (`sectionSockets.ts`); längden finns kvar när krysset tas bort.
  isFlush: z.boolean().optional().meta({ labelKey: 'param.isFlush', hintKey: 'hint.isFlush', isShownAtPart: true }),
  wallHeight: z.number().min(40).max(MAX_WALL_HEIGHT_MM).default(100).meta({ labelKey: 'param.wallHeight', unit: 'mm', step: 5 }),
  roof: z
    .enum(ROOF_TYPES)
    .default('gable')
    .meta({
      labelKey: 'param.roof',
      optionLabelKeys: Object.fromEntries(ROOF_TYPES.map((roof) => [roof, `roof.${roof}`])),
      valuesWhenChosen: ROOF_VALUES_WHEN_CHOSEN,
      ...roofField,
    }),
  isRoofTurned: z
    .boolean()
    .default(false)
    .meta({ labelKey: 'param.isRoofTurned', visibleWhen: { roof: SLOPED_ROOFS }, ...roofField }),
  roofPitch: z
    .number()
    .min(10)
    .max(60)
    .default(STANDARD_ROOF_PITCH_DEGREES)
    .meta({ labelKey: 'param.roofPitch', unit: '°', step: 1, visibleWhen: { roof: SLOPED_ROOFS }, ...roofField }),
  mansardLowerPitch: z
    .number()
    .min(50)
    .max(80)
    .default(70)
    .meta({ labelKey: 'param.mansardLowerPitch', unit: '°', step: 1, visibleWhen: { roof: ['mansard'] }, ...roofField }),
  mansardBreakHeight: z
    .number()
    .min(10)
    .max(150)
    .default(40)
    .meta({ labelKey: 'param.mansardBreakHeight', unit: 'mm', step: 5, visibleWhen: { roof: ['mansard'] }, ...roofField }),
  spirePitch: z
    .number()
    .min(45)
    .max(80)
    .default(STANDARD_SPIRE_PITCH_DEGREES)
    .meta({ labelKey: 'param.spirePitch', unit: '°', step: 1, visibleWhen: { roof: SPIRES }, ...roofField }),
  rimHeight: z
    .number()
    .min(0)
    .max(40)
    .default(15)
    .meta({
      labelKey: 'param.rimHeight',
      hintKey: 'hint.rimHeight',
      unit: 'mm',
      step: 1,
      visibleWhen: { roof: ['flat'] },
      ...roofField,
    }),
  eaveOverhang: z
    .number()
    .min(0)
    .max(40)
    .default(10)
    .meta({ labelKey: 'param.eaveOverhang', unit: 'mm', step: 1, ...roofField }),
  gableOverhang: z
    .number()
    .min(0)
    .max(40)
    .default(10)
    .meta({ labelKey: 'param.gableOverhang', unit: 'mm', step: 1, visibleWhen: { roof: ROOFS_WITH_GABLE_OVERHANG }, ...roofField }),
});

export type SectionParams = z.infer<typeof sectionParams>;

/** Taket är vridet 90° runt sin mitt, t.ex. sadeltakets nock tvärs över huset. Gäller bara tak med lutning. */
export function isRoofTurned(params: SectionParams): boolean {
  return params.isRoofTurned && SLOPED_ROOFS.includes(params.roof);
}
