import type { Instance } from '../../core/model/design';
import { readShownNumber } from '../../core/model/instanceNumbering';
import { findInstance } from '../../core/model/instanceTree';
import { activeDomain, translate } from '../activeDomain';

/**
 * Objektets namn i gränssnittet, t.ex. "Sektion 1" eller "Fönster 2" (ägarens val),
 * i stället för id:t S1 eller S1:F2, som bara står i ritningen. Fönstren räknas från 1
 * under varje sektion, eftersom id:t gör det.
 */
export function nameInstance(root: Instance, instanceId: string): string {
  const instance = findInstance(root, instanceId);
  if (!instance) return instanceId;
  const objectType = activeDomain.objectTypes.find((candidate) => candidate.id === instance.type);
  const label = objectType ? translate(objectType.labelKey) : instance.type;
  const number = readShownNumber(instanceId);
  return number === undefined ? label : `${label} ${number}`;
}
