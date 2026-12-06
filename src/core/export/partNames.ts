import { INSTANCE_ID_SEPARATOR, nameNumbered } from '../model/instanceNumbering';
import type { PartGroup } from '../layout/partGroups';
import type { Part } from '../model/part';
import { isPieceOf } from '../model/part';
import type { PlacedInstance } from '../pipeline/placeInstances';
import { coreStrings } from '../text/strings.sv';

/** Mellan leden i en dels namn, som i panelens brödsmula: Sektion 1 › Vägg 2. */
export const NAME_PATH_SEPARATOR = ' › ';

/** Mellan namnen när lika delar kommer från olika ställen, t.ex. två likadana torn. */
const PLACE_SEPARATOR = '; ';

/** Delens namn som led, t.ex. ["Sektion 1", "Vägg 2"]. */
export type PartPath = readonly string[];

/**
 * Varje dels namn med samma ord som 3D-vyn och panelen (ägarens önskan):
 * objekten från sektionen och nedåt, t.ex. Sektion 1 › Fönster 1, och sedan
 * delen: väggen den är (Vägg 2), takfallet (Tak sida 1)
 * eller delens eget namn (Fönsterlucka).
 */
export function listPartPaths(parts: readonly Part[], placed: readonly PlacedInstance[], resolveLabel: (key: string) => string): Map<string, PartPath> {
  const byId = new Map(placed.map((entry) => [entry.instance.id, entry]));
  const paths = new Map<string, PartPath>();
  for (const part of parts) {
    const entry = byId.get(part.sourceInstanceId);
    if (!entry) continue;
    const owners = listOwnerIds(part.sourceInstanceId).flatMap((id) => {
      const owner = byId.get(id);
      return owner ? [nameNumbered(resolveLabel(owner.objectType.labelKey), id)] : [];
    });
    paths.set(part.id, [...owners, ...namePlace(part, entry, resolveLabel)]);
  }
  return paths;
}

/** Objekten som id:t hör till, ytterst först: S1:K1:F1 ger S1, S1:K1 och S1:K1:F1. */
function listOwnerIds(instanceId: string): string[] {
  const names = instanceId.split(INSTANCE_ID_SEPARATOR);
  return names.map((_, index) => names.slice(0, index + 1).join(INSTANCE_ID_SEPARATOR));
}

/** Var på objektet delen sitter, med kopplingspunktens namn när delen har en, som väggarna. */
function namePlace(part: Part, entry: PlacedInstance, resolveLabel: (key: string) => string): string[] {
  const owned = entry.sockets.filter((socket) => socket.ownerPartId !== undefined && isPieceOf(part, socket.ownerPartId));
  const wall = owned.find((socket) => !socket.paramGroupKey);
  if (wall) return [resolveLabel(wall.labelKey)];
  const groupKey = part.paramGroupKey;
  if (!groupKey) return [resolveLabel(part.labelKey)];
  const side = owned.find((socket) => socket.paramGroupKey === groupKey);
  return side ? [nameGroupSide(resolveLabel(groupKey), resolveLabel(side.labelKey))] : [resolveLabel(groupKey), resolveLabel(part.labelKey)];
}

/** En sida i en grupp som ett namn, t.ex. "Tak sida 1" (ägarens val), i ritningen, brödsmulan och snabbvalen. */
export function nameGroupSide(groupName: string, sideName: string): string {
  return `${groupName} ${sideName.toLowerCase()}`;
}

/** Namnet på ritningen för delar med samma form, eller `label` när delarna saknar namn. */
export function describeGroup(group: PartGroup, paths: ReadonlyMap<string, PartPath>, label: string): string {
  const groupPaths = group.partIds.flatMap((id) => {
    const path = paths.get(id);
    return path ? [path] : [];
  });
  return groupPaths.length > 0 ? combinePartPaths(groupPaths) : label;
}

/** Delarna i byggordning och inom varje steg efter namnet, med talen i nummerordning: Sektion 1 › Vägg 1 före Vägg 2 och Sektion 2. */
export function sortByName(groups: readonly PartGroup[], paths: ReadonlyMap<string, PartPath>, nameGroup: (group: PartGroup) => string): PartGroup[] {
  const compareNames = (a: string, b: string) => a.localeCompare(b, 'sv', { numeric: true });
  const firstNameOf = (group: PartGroup) => paths.get(group.partIds[0] ?? '')?.join(' ') ?? nameGroup(group);
  return [...groups].sort((a, b) => a.buildStep - b.buildStep || compareNames(firstNameOf(a), firstNameOf(b)));
}

/**
 * Ett namn för delar med samma form. Led som skiljer sig bara i numret slås
 * ihop, t.ex. Sektion 1 › Vägg 1 och 3, och likadana delar på flera objekt
 * blir Sektion 2 och 3 › Vägg 1.
 */
export function combinePartPaths(paths: readonly PartPath[]): string {
  const tailsByHead = new Map<string, string[]>();
  for (const path of paths) {
    const head = path.slice(0, -1).join(NAME_PATH_SEPARATOR);
    const tails = tailsByHead.get(head) ?? [];
    const tail = path[path.length - 1] ?? '';
    if (!tails.includes(tail)) tails.push(tail);
    tailsByHead.set(head, tails);
  }
  const headsByTail = new Map<string, string[]>();
  for (const [head, tails] of tailsByHead) {
    const tail = combineNumbered(tails);
    headsByTail.set(tail, [...(headsByTail.get(tail) ?? []), head]);
  }
  return [...headsByTail]
    .map(([tail, heads]) => {
      const head = combineNumbered(heads);
      return head ? `${head}${NAME_PATH_SEPARATOR}${tail}` : tail;
    })
    .join(PLACE_SEPARATOR);
}

/** "Vägg 1" och "Vägg 3" blir "Vägg 1 och 3"; olika namn räknas upp. */
function combineNumbered(names: readonly string[]): string {
  const numbered = names.map((name) => /^(.*\S) (\d+)$/.exec(name));
  const stem = numbered[0]?.[1];
  if (names.length > 1 && numbered.every((match) => match?.[1] === stem)) {
    const numbers = numbered.map((match) => Number(match?.[2])).sort((a, b) => a - b);
    return `${stem} ${coreStrings.joinList(numbers.map(String))}`;
  }
  return coreStrings.joinList(names);
}
