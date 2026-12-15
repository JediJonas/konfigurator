import type { Design } from '../model/design';
import type { Domain } from '../model/domain';
import { findInstance } from '../model/instanceTree';
import type { StepDirection } from './stepInstance';
import { stepAlongSocket, stepParam } from './stepInstance';

/** Ett steg för ett av flera markerade objekt: läget längs kopplingspunkten eller ett talfält. */
export type InstanceStep =
  { kind: 'along'; instanceId: string; direction: StepDirection } | { kind: 'param'; instanceId: string; key: string; direction: StepDirection };

/**
 * Tar ett steg med flera objekt på en gång (piltangenterna med flera
 * markerade), med samma regler som för ett objekt (`stepAlongSocket`,
 * `stepParam`). Alla stegen går eller inget, så att objekten håller ihop.
 * Objektet längst fram i flyttens riktning flyttas först, så att det inte står
 * i vägen för det bakom; går det inte prövas ordningen baklänges.
 * Ger `undefined` när något av stegen inte går.
 */
export function stepInstances(design: Design, domain: Domain, steps: readonly InstanceStep[]): Design | undefined {
  if (steps.length === 0) return undefined;
  const ordered = orderFrontFirst(design, steps);
  return applyAll(design, domain, ordered) ?? applyAll(design, domain, [...ordered].reverse());
}

function applyAll(design: Design, domain: Domain, steps: readonly InstanceStep[]): Design | undefined {
  let current: Design | undefined = design;
  for (const step of steps) {
    if (!current) return undefined;
    current =
      step.kind === 'along'
        ? stepAlongSocket(current, domain, step.instanceId, step.direction)
        : stepParam(current, domain, { instanceId: step.instanceId, key: step.key, direction: step.direction });
  }
  return current;
}

/** Flyttarna ordnade efter hur långt fram de står i sin riktning längs kopplingspunkten, främst först. */
function orderFrontFirst(design: Design, steps: readonly InstanceStep[]): InstanceStep[] {
  const leadOf = (step: InstanceStep) => (step.kind === 'along' ? (findInstance(design.root, step.instanceId)?.attachment?.u ?? 0) * step.direction : 0);
  return [...steps].sort((first, second) => leadOf(second) - leadOf(first));
}
