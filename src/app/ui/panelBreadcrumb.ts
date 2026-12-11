import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { groupPanelEntries } from './panelEntries';
import type { SocketRef } from '../state/designStore';
import { findChosenGroupSocket, groupKeyOfPlace, listGroupSockets } from './panelWalls';

/** Vad som är utfällt inuti en sektion: en vägg eller en fältgrupp, t.ex. taket. */
export interface OpenPlace {
  wallPartId?: string;
  groupKey?: string;
}

/** Ett led i brödsmulan och vad ett tryck på det öppnar. */
export type Crumb =
  | { kind: 'house' }
  | { kind: 'instance'; instanceId: string }
  | { kind: 'place'; instanceId: string; place: OpenPlace; labelKey: string; sideLabelKey?: string };

/**
 * Var man är i panelen, från huset ner till det som är öppet, t.ex.
 * Hus › Sektion 1 › Vägg 2 › Fönster 1 eller Hus › Sektion 1 › Tak ›
 * Takkupa 1 › Fönster 1 (ägarens önskan). `sectionPlace` är det som är
 * utfällt i den öppna sektionen när inget objekt under den är öppet. Står
 * man på taket visas också det valda takfallet, Tak sida 2 (ägarens
 * val), som `sideLabelKey`.
 */
export function listCrumbs(
  placed: readonly PlacedInstance[],
  openInstanceId: string | undefined,
  sectionPlace: { instanceId?: string; part: OpenPlace },
  selectedGroupSocket?: SocketRef,
): Crumb[] {
  const crumbs: Crumb[] = [{ kind: 'house' }];
  const headedIds = new Set(groupPanelEntries(placed).map(({ entry }) => entry.instance.id));
  const byId = new Map(placed.map((entry) => [entry.instance.id, entry]));
  // Objekten under sektionen, ytterst först, t.ex. kupan och sedan fönstret i den.
  const nestedChain: PlacedInstance[] = [];
  let current = openInstanceId ? byId.get(openInstanceId) : undefined;
  while (current && !headedIds.has(current.instance.id)) {
    nestedChain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  if (!current) return crumbs;
  const section = current;
  crumbs.push({ kind: 'instance', instanceId: section.instance.id });
  const outermost = nestedChain[0];
  const place = outermost ? placeOf(outermost) : sectionPlace.instanceId === section.instance.id ? sectionPlace.part : {};
  const labelKey = labelKeyOfPlace(section, place);
  if (labelKey) {
    const side =
      !outermost && place.groupKey
        ? findChosenGroupSocket(listGroupSockets(section, [], place.groupKey).sockets, section.instance.id, selectedGroupSocket)
        : undefined;
    crumbs.push({ kind: 'place', instanceId: section.instance.id, place, labelKey, ...(side ? { sideLabelKey: side.labelKey } : {}) });
  }
  return [...crumbs, ...nestedChain.map((entry): Crumb => ({ kind: 'instance', instanceId: entry.instance.id }))];
}

/** Det som fälls ut runt ett objekt utan egna kopplingspunkter: väggen det sitter på, eller gruppen, t.ex. taket för en takkupa. */
export function placeOf(leaf: PlacedInstance): OpenPlace {
  const groupKey = groupKeyOfPlace(leaf);
  return groupKey ? { groupKey } : { wallPartId: leaf.socket?.ownerPartId };
}

/** Texten för väggen eller gruppen, t.ex. "Vägg 2" eller "Tak". */
function labelKeyOfPlace(section: PlacedInstance, place: OpenPlace): string | undefined {
  if (place.groupKey) return place.groupKey;
  if (!place.wallPartId) return undefined;
  return section.sockets.find((socket) => socket.ownerPartId === place.wallPartId && !socket.paramGroupKey)?.labelKey;
}

/** Om brödsmulans sista led är objektet, alltså det man står på. */
export function isCurrentCrumb(crumbs: Crumb[], instanceId: string): boolean {
  const last = crumbs[crumbs.length - 1];
  return last?.kind === 'instance' && last.instanceId === instanceId;
}

/** Om man står på en vägg eller taket och inte på något som sitter där. */
export function isCurrentPlace(crumbs: Crumb[]): boolean {
  return crumbs[crumbs.length - 1]?.kind === 'place';
}
