import type { Design, Instance } from '../model/design';
import type { Domain } from '../model/domain';
import { addChildInstance } from '../model/instanceTree';
import { nextInstanceId } from '../model/instanceNumbering';
import { findObjectType, placeInstances } from '../pipeline/placeInstances';
import { findErrorsFor, listErrorKeys, listSearchOffsets } from './placement';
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

/** Lägger in kopian och allt som sitter på den med nästa lediga id:n, t.ex. S1:F3 och S1:K2:F1. */
function insertCopy(root: Instance, domain: Domain, parentId: string, copied: Instance): { root: Instance; id: string } {
  const objectType = findObjectType(domain, copied.type);
  const id = nextInstanceId(root, parentId, copied.type, objectType.instanceIdPrefix);
  let next = addChildInstance(root, parentId, { ...copied, id, children: [] });
  for (const child of copied.children) next = insertCopy(next, domain, id, child).root;
  return { root: next, id };
}
