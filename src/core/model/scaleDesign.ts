import type { Attachment, Design, Instance } from './design';
import type { ObjectType } from './objectType';
import type { ParamField } from './paramForm';
import { describeParams, isFieldVisible } from './paramForm';
import { SNAP_STEP_MM } from '../rules/placement';

/** Fält med den här enheten är längder och skalas; vinklar, antal och val står kvar. */
const LENGTH_UNIT = 'mm';

/** Steget ett skalat mått avrundas till när fältet inte anger något. */
const DEFAULT_ROUNDING_STEP_MM = 1;

type NumberField = Extract<ParamField, { kind: 'number' }>;

/**
 * Skalar alla längder i designen med `factor`, t.ex. 1,1 för 10 % större:
 * objektens mått och var de sitter längs sina kopplingspunkter. Varje mått
 * avrundas till fältets steg, t.ex. 5 mm för väggarna och 1 mm för takutsprången,
 * och lägena till snäppsteget. Ett mått som skulle bli mindre eller större än
 * fältet tillåter stannar vid fältets gräns. Vinklar, antal, val och materialets tjocklek
 * ändras inte, eftersom skivorna är lika tjocka i ett större hus.
 */
export function scaleDesign(design: Design, objectTypes: readonly ObjectType[], factor: number): Design {
  const fieldsByType = describeLengthFields(objectTypes);
  return { ...design, root: scaleInstance(design.root, fieldsByType, factor) };
}

/**
 * Den största faktorn som designen kan skalas med utan att något mått går
 * förbi sitt fälts största värde, t.ex. ett torn som redan är 400 mm högt.
 * Mindre går alltid: ett mått som når sitt minsta värde, t.ex. ett litet
 * fönster i en takkupa, stannar där. Reglerna, t.ex. att varje bit ryms på
 * plåten, prövas inte här utan när huset räknas.
 */
export function findLargestScale(design: Design, objectTypes: readonly ObjectType[]): number {
  const fieldsByType = describeLengthFields(objectTypes);
  let largest = Number.POSITIVE_INFINITY;
  visitInstances(design.root, (instance) => {
    for (const { field, value } of listScaledValues(instance, fieldsByType)) {
      if (value > 0 && field.max !== undefined) largest = Math.min(largest, field.max / value);
    }
  });
  return largest;
}

function describeLengthFields(objectTypes: readonly ObjectType[]): Map<string, { lengths: NumberField[]; all: ParamField[] }> {
  return new Map(
    objectTypes.map((objectType) => {
      const all = describeParams(objectType.params);
      const lengths = all.filter((field): field is NumberField => field.kind === 'number' && field.meta.unit === LENGTH_UNIT);
      return [objectType.id, { lengths, all }];
    }),
  );
}

/**
 * Längdfälten som skalas på objektet, med värdet de har nu. Ett fält som inte
 * står i parametrarna skalas bara när det syns, så att t.ex. mansardtakets
 * brytlinje inte skrivs in i ett sadeltak och gör länken längre.
 */
function listScaledValues(instance: Instance, fieldsByType: ReturnType<typeof describeLengthFields>): { field: NumberField; value: number }[] {
  const fields = fieldsByType.get(instance.type);
  if (!fields) return [];
  return fields.lengths
    .filter((field) => instance.params[field.key] !== undefined || isFieldVisible(field, instance.params, fields.all))
    .map((field) => ({ field, value: readNumber(instance.params[field.key], field.defaultValue) }));
}

function scaleInstance(instance: Instance, fieldsByType: ReturnType<typeof describeLengthFields>, factor: number): Instance {
  const scaled = listScaledValues(instance, fieldsByType).map(({ field, value }) => [field.key, scaleLength(value, factor, field)]);
  return {
    ...instance,
    params: { ...instance.params, ...Object.fromEntries(scaled) },
    attachment: instance.attachment ? scaleAttachment(instance.attachment, factor) : undefined,
    children: instance.children.map((child) => scaleInstance(child, fieldsByType, factor)),
  };
}

function scaleLength(value: number, factor: number, field: NumberField): number {
  const rounded = roundToStep(value * factor, field.meta.step ?? DEFAULT_ROUNDING_STEP_MM);
  return Math.min(field.max ?? rounded, Math.max(field.min ?? rounded, rounded));
}

function scaleAttachment(attachment: Attachment, factor: number): Attachment {
  return { ...attachment, u: roundToStep(attachment.u * factor, SNAP_STEP_MM), v: roundToStep(attachment.v * factor, SNAP_STEP_MM) };
}

/** Närmaste multipel av steget, utan −0 och flyttalsrester som 0,30000000000000004. */
function roundToStep(value: number, step: number): number {
  const rounded = Math.round(value / step) * step;
  return Number(rounded.toFixed(6)) + 0;
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function visitInstances(instance: Instance, visit: (instance: Instance) => void): void {
  visit(instance);
  instance.children.forEach((child) => visitInstances(child, visit));
}
