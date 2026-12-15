import type { Instance } from './design';
import { findInstance, listAncestorsFrom, listInstances, removeInstance } from './instanceTree';

/** Skiljetecknet mellan sektionen och objektet i ett id, t.ex. S1:F2 (ägarens val). */
export const INSTANCE_ID_SEPARATOR = ':';

/**
 * Ett objekt som togs bort och numren som flyttades ner efteråt, t.ex. S3 → S2.
 * `renames` gäller id:n i designen före borttagningen.
 */
export interface InstanceRemoval {
  root: Instance;
  removedId: string;
  /** Objektet och allt som satt på det. */
  removedIds: string[];
  renames: Map<string, string>;
}

/**
 * Nästa lediga id för ett nytt objekt på `parentId`, t.ex. S1:F3 när S1:F1 och S1:F2
 * finns. Objekt räknas under närmaste förälder av en annan typ (ägarens val), så att
 * fönstren börjar på 1 under varje sektion och en sektion på en annan sektion räknas
 * bland husets sektioner (S2, inte S1:S1).
 */
export function nextInstanceId(root: Instance, parentId: string, type: string, prefix: string): string {
  const scope = listAncestorsFrom(root, parentId).find((ancestor) => ancestor.type !== type);
  const start = scope && scope !== root ? `${scope.id}${INSTANCE_ID_SEPARATOR}${prefix}` : prefix;
  const ids = new Set([root, ...listInstances(root)].map((instance) => instance.id));
  let number = 1;
  while (ids.has(`${start}${number}`)) number += 1;
  return `${start}${number}`;
}

/**
 * Ger alla objekt id:n efter sin sektion, med nummer 1, 2, 3 … utan glapp och i samma
 * ordning som förut, t.ex. efter en borttagning eller för en design sparad med löpnummer
 * (F4 → S2:F1). Id:n som inte slutar på bokstäver och ett nummer, t.ex. "plate", lämnas.
 */
export function renumberInstances(root: Instance): { root: Instance; renames: Map<string, string> } {
  const instances = listInstances(root);
  const scopeOf = new Map<string, Instance>();
  const groups = new Map<string, Instance[]>();
  const visit = (instance: Instance, scope: Instance) => {
    for (const child of instance.children) {
      const childScope = child.type === instance.type ? scope : instance;
      scopeOf.set(child.id, childScope);
      const name = readLastName(child.id);
      if (name) {
        const key = `${childScope.id}|${name.prefix}`;
        groups.set(key, [...(groups.get(key) ?? []), child]);
      }
      visit(child, childScope);
    }
  };
  visit(root, root);
  const numbers = new Map<string, number>();
  for (const members of groups.values()) {
    [...members]
      .sort((a, b) => (readLastName(a.id)?.number ?? 0) - (readLastName(b.id)?.number ?? 0))
      .forEach((member, index) => numbers.set(member.id, index + 1));
  }
  // Föräldrarna kommer före barnen i trädordningen, så sektionens nya id är känt när fönstret får sitt.
  const renamed = new Map<string, string>([[root.id, root.id]]);
  for (const instance of instances) {
    const name = readLastName(instance.id);
    const number = numbers.get(instance.id);
    const scope = scopeOf.get(instance.id);
    if (!name || number === undefined || !scope) {
      renamed.set(instance.id, instance.id);
      continue;
    }
    const start = scope === root ? '' : `${renamed.get(scope.id) ?? scope.id}${INSTANCE_ID_SEPARATOR}`;
    renamed.set(instance.id, `${start}${name.prefix}${number}`);
  }
  const renames = new Map([...renamed].filter(([before, after]) => before !== after));
  return { root: renames.size === 0 ? root : renameInstances(root, renames), renames };
}

/** Tar bort ett objekt och numrerar om de andra (ägarens val), t.ex. S3 blir S2 och S3:F1 blir S2:F1 när S2 tas bort. */
export function removeAndRenumber(root: Instance, instanceId: string): InstanceRemoval {
  const removed = findInstance(root, instanceId);
  const removedInstances = removed ? [removed, ...listInstances(removed)] : [];
  const renumbered = renumberInstances(removeInstance(root, instanceId));
  return { root: renumbered.root, removedId: instanceId, removedIds: removedInstances.map((instance) => instance.id), renames: renumbered.renames };
}

/** Flera objekt som togs bort på en gång. `renames` och `removedIds` gäller id:n i designen före borttagningen. */
export interface InstancesRemoval {
  root: Instance;
  removedIds: string[];
  renames: Map<string, string>;
}

/**
 * Tar bort flera objekt, ett i taget med omnumrering emellan, t.ex. fönster 1
 * och fönster 3, där fönster 3 heter fönster 2 när det tas bort. Ett objekt som
 * redan försvann med det det satt på hoppas över.
 */
export function removeAllAndRenumber(root: Instance, instanceIds: readonly string[]): InstancesRemoval {
  let current = root;
  // Varje objekts id i den ursprungliga designen och i den som tagits bort ur hittills.
  const currentIdOf = new Map(listInstances(root).map((instance) => [instance.id, instance.id]));
  const removedIds: string[] = [];
  for (const originalId of instanceIds) {
    const id = currentIdOf.get(originalId);
    if (id === undefined || !findInstance(current, id)) continue;
    const removal = removeAndRenumber(current, id);
    current = removal.root;
    const removedNow = new Set(removal.removedIds);
    for (const [original, now] of currentIdOf) {
      if (removedNow.has(now)) {
        currentIdOf.delete(original);
        removedIds.push(original);
      } else {
        const renamed = removal.renames.get(now);
        if (renamed !== undefined) currentIdOf.set(original, renamed);
      }
    }
  }
  const renames = new Map([...currentIdOf].filter(([original, now]) => original !== now));
  return { root: current, removedIds, renames };
}

/**
 * Borttagningen som gör `before` till `after`, om det är en, t.ex. för att veta
 * vilket objekt som kommer tillbaka och vilka nummer som flyttas när man ångrar.
 */
export function findRemoval(before: Instance, after: Instance): InstanceRemoval | undefined {
  const target = JSON.stringify(after);
  for (const instance of listInstances(before)) {
    const removal = removeAndRenumber(before, instance.id);
    if (JSON.stringify(removal.root) === target) return removal;
  }
  return undefined;
}

/** Objektets namn med numret som visas, t.ex. "Sektion 1" eller "Fönster 2" för S1:F2. */
export function nameNumbered(label: string, instanceId: string): string {
  const number = readShownNumber(instanceId);
  return number === undefined ? label : `${label} ${number}`;
}

/** Numret som visas i gränssnittet, t.ex. 2 för S1:F2, eller inget för ett id utan nummer. */
export function readShownNumber(instanceId: string): number | undefined {
  return readLastName(instanceId)?.number;
}

/** Sista ledet i id:t som bokstäver och nummer, t.ex. F och 2 för S1:F2. */
function readLastName(id: string): { prefix: string; number: number } | undefined {
  const last = id.slice(id.lastIndexOf(INSTANCE_ID_SEPARATOR) + 1);
  const match = /^([A-Za-z]+)([1-9]\d*)$/.exec(last);
  return match ? { prefix: match[1]!, number: Number(match[2]) } : undefined;
}

function renameInstances(instance: Instance, renames: ReadonlyMap<string, string>): Instance {
  return { ...instance, id: renames.get(instance.id) ?? instance.id, children: instance.children.map((child) => renameInstances(child, renames)) };
}
