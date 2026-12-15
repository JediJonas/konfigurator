import type { Design, Instance } from '../model/design';
import type { Domain } from '../model/domain';
import { addChildInstance } from '../model/instanceTree';
import { nextInstanceId } from '../model/instanceNumbering';
import { findObjectType, placeInstances } from '../pipeline/placeInstances';
import { findErrorsFor, listErrorKeys, listSearchOffsets, SNAP_STEP_MM } from './placement';
import { listAlternativeSockets } from './socketChoice';

/** Var en kopia ska klistras in: en kopplingspunkt på föräldern, och läget att börja leta från. */
export interface PasteRequest {
  parentId: string;
  socketId: string;
  copied: Instance;
  /** Läget längs punkten att börja från, t.ex. där originalet sitter. Annars mitten. */
  preferredU?: number;
}

/**
 * Lägger in en kopia av ett objekt, med samma mått och val och det som sitter
 * på det (t.ex. kupans fönster), och nya id:n. Den sätts på närmaste läge från
 * `preferredU` som klarar reglerna, i punkten man bad om eller dess alternativ
 * (t.ex. väggen under takfoten för en skorsten). Ryms kopian inte med det som
 * sitter på den prövas den utan. Ryms den inte längs punkten prövas objekttypens
 * andra lägen (`listOtherPlacements`), t.ex. ett fönster ovanför ett annat.
 * Designen är oförändrad när inget går.
 */
export function pasteInstance(design: Design, domain: Domain, request: PasteRequest): Design {
  const { parentId, socketId, copied, preferredU = 0 } = request;
  const objectType = findObjectType(domain, copied.type);
  const parent = placeInstances(design, domain).find((entry) => entry.instance.id === parentId);
  const socket = parent?.sockets.find((candidate) => candidate.id === socketId);
  if (!parent || !socket) return design;
  const alternatives = listAlternativeSockets(parent.sockets, socket, objectType);
  const ordered = [...alternatives.filter((candidate) => candidate.id === socketId), ...alternatives.filter((candidate) => candidate.id !== socketId)];
  const before = listErrorKeys(design, domain);
  const variants = copied.children.length > 0 ? [copied, { ...copied, children: [] }] : [copied];
  for (const variant of variants) {
    for (const target of ordered) {
      const reach = Math.max(...target.bounds.map((point) => Math.abs(point.x)));
      const start = target.id === socketId ? preferredU : 0;
      const offsets = [0, ...listSearchOffsets(2 * reach)].map((offset) => start + offset).filter((u) => Math.abs(u) <= reach);
      // Samma storlek på andra lägen, t.ex. ett fönster ovanför ett annat, prövas när kopian inte ryms längs punkten på sin egen höjd.
      const placements = [variant.params, ...(objectType.listOtherPlacements?.(target, variant.params) ?? [])];
      for (const params of placements) {
        for (const u of offsets) {
          const { root, id } = insertCopy(design.root, domain, parentId, {
            ...variant,
            params,
            attachment: { ...(variant.attachment ?? { v: 0, rotationDegrees: 0 }), socketId: target.id, u },
          });
          const candidate = { ...design, root };
          if (findErrorsFor(candidate, domain, { instanceId: id, before }, (key) => key).length === 0) return candidate;
        }
      }
    }
  }
  return design;
}

/** Var flera kopior ska klistras in: en kopplingspunkt på föräldern, med kopiorna i den ordning de ska få nummer. */
export interface GroupPasteRequest {
  parentId: string;
  socketId: string;
  /** Objekt som satt på samma kopplingspunkt, t.ex. två fönster på samma vägg. */
  copied: readonly Instance[];
}

/**
 * Lägger in kopior av flera objekt som satt på samma kopplingspunkt, med samma
 * avstånd mellan sig som originalen längs punkten och samma höjd. Gruppens mitt
 * sätts på närmaste snäppläge från punktens mitt där ingen kopia ger nya fel.
 * Ryms de inte på sin höjd prövas hela gruppen högre och lägre, lika mycket för
 * alla, efter det första objektets andra lägen (`listOtherPlacements`). Ryms de
 * inte med det som sitter på dem prövas de utan. Designen är oförändrad när
 * inget går.
 */
export function pasteInstances(design: Design, domain: Domain, request: GroupPasteRequest): Design {
  const { parentId, socketId, copied } = request;
  const parent = placeInstances(design, domain).find((entry) => entry.instance.id === parentId);
  const socket = parent?.sockets.find((candidate) => candidate.id === socketId);
  const [first] = copied;
  if (!socket || !first) return design;
  const offsets = copied.map((instance) => instance.attachment?.u ?? 0);
  const middle = (Math.min(...offsets) + Math.max(...offsets)) / 2;
  const reach = Math.max(...socket.bounds.map((point) => Math.abs(point.x)));
  // I snäppsteg, så att en tät grupp hittar en lucka som bara är ett steg bred.
  const centers = [0, ...listSnapOffsets(2 * reach)].filter((u) => Math.abs(u) <= reach);
  const before = listErrorKeys(design, domain);
  const hasChildren = copied.some((instance) => instance.children.length > 0);
  const variants = hasChildren ? [copied, copied.map((instance) => ({ ...instance, children: [] }))] : [copied];
  // Samma höjd först, sedan hela gruppen högre eller lägre, som ett ensamt fönster ovanför ett annat.
  const firstType = findObjectType(domain, first.type);
  const shifts = [{}, ...(firstType.listOtherPlacements?.(socket, first.params) ?? []).map((params) => describeShift(first.params, params))];
  for (const variant of variants) {
    for (const shift of shifts) {
      for (const center of centers) {
        let root = design.root;
        for (const instance of variant) {
          const u = center + (instance.attachment?.u ?? 0) - middle;
          const params = shiftParams(instance.params, shift);
          root = insertCopy(root, domain, parentId, {
            ...instance,
            params,
            attachment: { ...(instance.attachment ?? { v: 0, rotationDegrees: 0 }), socketId, u },
          }).root;
        }
        const candidate = { ...design, root };
        if ([...listErrorKeys(candidate, domain)].every((key) => before.has(key))) return candidate;
      }
    }
  }
  return design;
}

/** Hur mycket varje talfält ändras från `from` till `to`, t.ex. 20 mm högre över golvet. */
function describeShift(from: Record<string, unknown>, to: Record<string, unknown>): Record<string, number> {
  const shift: Record<string, number> = {};
  for (const [key, value] of Object.entries(to)) {
    const old = from[key];
    if (typeof value === 'number' && typeof old === 'number' && value !== old) shift[key] = value - old;
  }
  return shift;
}

/** Fälten flyttade lika mycket som för det första objektet; fält som objektet saknar lämnas. */
function shiftParams(params: Record<string, unknown>, shift: Record<string, number>): Record<string, unknown> {
  const shifted = { ...params };
  for (const [key, delta] of Object.entries(shift)) {
    const value = params[key];
    if (typeof value === 'number') shifted[key] = value + delta;
  }
  return shifted;
}

/** Lägen från mitten och utåt i snäppsteg, omväxlande åt båda hållen: 5, −5, 10, −10 … */
function listSnapOffsets(reach: number): number[] {
  const offsets: number[] = [];
  for (let distance = SNAP_STEP_MM; distance <= reach; distance += SNAP_STEP_MM) offsets.push(distance, -distance);
  return offsets;
}

/** Lägger in kopian och allt som sitter på den med nästa lediga id:n, t.ex. S1:F3 och S1:K2:F1. */
function insertCopy(root: Instance, domain: Domain, parentId: string, copied: Instance): { root: Instance; id: string } {
  const objectType = findObjectType(domain, copied.type);
  const id = nextInstanceId(root, parentId, copied.type, objectType.instanceIdPrefix);
  let next = addChildInstance(root, parentId, { ...copied, id, children: [] });
  for (const child of copied.children) next = insertCopy(next, domain, id, child).root;
  return { root: next, id };
}
