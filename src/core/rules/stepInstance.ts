import type { Design } from '../model/design';
import type { Domain } from '../model/domain';
import { findInstance } from '../model/instanceTree';
import type { ParamField } from '../model/paramForm';
import { describeParams, isFieldVisible } from '../model/paramForm';
import { findObjectType } from '../pipeline/placeInstances';
import { setParamWithinRules } from './paramAdjustment';
import { listErrorKeys, MAX_GAP_STEPS, SNAP_STEP_MM, withOffset } from './placement';
import { attachInFittingSockets } from './socketChoice';

/** Steget för ett fält som inte anger något. */
const DEFAULT_PARAM_STEP = 1;

/** Ett steg åt ett håll: 1 ökar och −1 minskar. */
export type StepDirection = 1 | -1;

/**
 * Flyttar objektet ett snäppsteg längs kopplingspunktens u, till nästa läge som
 * inte ger nya fel. Korta glapp där inget går hoppas över (`MAX_GAP_STEPS`),
 * som i fältet för läget, och objektet får byta kopplingspunkt på vägen, t.ex.
 * förbi väggens hörn. Ger `undefined` när det inte går att flytta dit.
 */
export function stepAlongSocket(design: Design, domain: Domain, instanceId: string, direction: StepDirection): Design | undefined {
  const attachment = findInstance(design.root, instanceId)?.attachment;
  if (!attachment) return undefined;
  return findFirstFitting(design, domain, (step) =>
    attachInFittingSockets(withOffset(design, instanceId, attachment.u + direction * step * SNAP_STEP_MM), domain, [instanceId]),
  );
}

/**
 * Ändrar ett talfält på objektet ett steg (fältets `step`) åt ett håll, till
 * nästa värde inom schemats gränser som inte ger nya fel, med samma rättning
 * som när fältet ändras i panelen (`setParamWithinRules`). Ett fält som inte
 * finns, inte är ett tal eller inte visas, t.ex. höjden på ett runt fönster,
 * ändras inte. Ger `undefined` när det inte går.
 */
export function stepParam(design: Design, domain: Domain, request: { instanceId: string; key: string; direction: StepDirection }): Design | undefined {
  const { instanceId, key, direction } = request;
  const instance = findInstance(design.root, instanceId);
  if (!instance) return undefined;
  const fields = describeParams(findObjectType(domain, instance.type).params);
  const field = fields.find((candidate): candidate is Extract<ParamField, { kind: 'number' }> => candidate.key === key && candidate.kind === 'number');
  if (!field || !isFieldVisible(field, instance.params, fields)) return undefined;
  const current = instance.params[key] ?? field.defaultValue;
  if (typeof current !== 'number') return undefined;
  const step = field.meta.step ?? DEFAULT_PARAM_STEP;
  const isWithinSchema = (value: number) => (field.min === undefined || value >= field.min) && (field.max === undefined || value <= field.max);
  return findFirstFitting(design, domain, (count) => {
    const value = current + direction * count * step;
    return isWithinSchema(value) ? setParamWithinRules(design, domain, { instanceId, key, value }) : undefined;
  });
}

/**
 * Den första designen, steg 1, 2 … bort, som inte har några fel som designen
 * saknade innan. Fel som fanns innan räknas inte, så att man kan flytta sig ur
 * ett fel. Ger upp efter `MAX_GAP_STEPS` + 1 steg i rad, eller där `atStep` inte ger något.
 */
function findFirstFitting(design: Design, domain: Domain, atStep: (count: number) => Design | undefined): Design | undefined {
  const before = listErrorKeys(design, domain);
  for (let count = 1; count <= MAX_GAP_STEPS + 1; count++) {
    const candidate = atStep(count);
    if (!candidate) return undefined;
    if ([...listErrorKeys(candidate, domain)].every((key) => before.has(key))) return candidate;
  }
  return undefined;
}
