import { z } from 'zod';
import { ROOF_VALUES_WHEN_CHOSEN, STANDARD_ROOF_PITCH_DEGREES } from '../sectionParams';

/** Kupans tak har en egen grupp, så att den inte blandas ihop med husets tak som den står under. */
export const DORMER_ROOF_GROUP_KEY = 'group.dormerRoof';
/** Kupans tak ärvs från förra kupan på samma hus, men inte från huset (ägarens val). */
const roofField = { groupKey: DORMER_ROOF_GROUP_KEY, isInherited: true } as const;

/**
 * Kupans taktyper: sadeltak med nocken ut från huset, pulpettak som lutar
 * flackare än huset, eller mansardtak med gavlar (ägarens önskan), räknat som husets.
 */
export const DORMER_ROOF_TYPES = ['gable', 'shed', 'mansard'] as const;

export const MIN_DORMER_WIDTH_MM = 30;
export const MIN_DORMER_WALL_HEIGHT_MM = 15;
/** Mansardtakets brytpunkt över kupans väggar; lägre än husets, eftersom kupan är liten. */
export const DORMER_MANSARD_BREAK_HEIGHT_MM = 15;

/**
 * Takkupans mått. Läget längs taket är kopplingspunktens u, och avståndet
 * från takfoten mäts längs lutningen till framväggens utsida. Djupet räknas
 * ut: kupan går in tills dess tak möter husets tak.
 */
export const dormerParams = z.object({
  eaveDistance: z
    .number()
    .min(0)
    .max(300)
    .default(20)
    .meta({ labelKey: 'param.eaveDistance', hintKey: 'hint.dormerEaveDistance', unit: 'mm', step: 5, isInherited: true }),
  width: z.number().min(MIN_DORMER_WIDTH_MM).max(200).default(50).meta({ labelKey: 'param.width', unit: 'mm', step: 5, isInherited: true }),
  wallHeight: z
    .number()
    .min(MIN_DORMER_WALL_HEIGHT_MM)
    .max(150)
    .default(25)
    .meta({ labelKey: 'param.wallHeight', hintKey: 'hint.dormerWallHeight', unit: 'mm', step: 5, isInherited: true }),
  roof: z
    .enum(DORMER_ROOF_TYPES)
    .default('gable')
    .meta({
      labelKey: 'param.roof',
      optionLabelKeys: Object.fromEntries(DORMER_ROOF_TYPES.map((roof) => [roof, `roof.${roof}`])),
      valuesWhenChosen: ROOF_VALUES_WHEN_CHOSEN,
      ...roofField,
    }),
  roofPitch: z
    .number()
    .min(10)
    .max(60)
    .default(STANDARD_ROOF_PITCH_DEGREES)
    .meta({ labelKey: 'param.roofPitch', unit: '°', step: 1, ...roofField }),
  mansardLowerPitch: z
    .number()
    .min(50)
    .max(80)
    .default(70)
    .meta({ labelKey: 'param.mansardLowerPitch', unit: '°', step: 1, visibleWhen: { roof: ['mansard'] }, ...roofField }),
  mansardBreakHeight: z
    .number()
    .min(5)
    .max(100)
    .default(DORMER_MANSARD_BREAK_HEIGHT_MM)
    .meta({ labelKey: 'param.mansardBreakHeight', hintKey: 'hint.mansardBreakHeight', unit: 'mm', step: 5, visibleWhen: { roof: ['mansard'] }, ...roofField }),
  eaveOverhang: z
    .number()
    .min(0)
    .max(20)
    .default(5)
    .meta({ labelKey: 'param.eaveOverhang', hintKey: 'hint.eaveOverhang', unit: 'mm', step: 1, ...roofField }),
  gableOverhang: z
    .number()
    .min(0)
    .max(20)
    .default(5)
    .meta({ labelKey: 'param.gableOverhang', unit: 'mm', step: 1, ...roofField }),
});

export type DormerParams = z.infer<typeof dormerParams>;
