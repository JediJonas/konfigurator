import type { Design, Instance } from '../model/design';
import type { Domain } from '../model/domain';
import { addChildInstance, findInstance } from '../model/instanceTree';
import { findObjectType } from '../pipeline/placeInstances';
import type { ChildRequest } from './placement';
import { proposeChild } from './placement';

/**
 * Lägger till förslaget när det klarar reglerna, och sedan de objekt som
 * objekttypen får direkt (`startsWith`), var och en bara om den också klarar
 * reglerna. Ett fönster som inte ryms i en ny takkupa hindrar alltså inte kupan.
 * Designen är oförändrad när förslaget självt inte går.
 */
export function addProposedChild(design: Design, domain: Domain, request: ChildRequest): Design {
  const { instance } = prepareChild(design, domain, request);
  return instance ? addProposedInstance(design, request.parentId, instance) : design;
}

/** Objektet som ett förslag ger, eller varför det inte går. */
export interface PreparedChild {
  /** Det nya objektet med de objekt det får direkt som barn. Saknas när förslaget inte klarar reglerna. */
  instance?: Instance;
  /** Regelns text när en regel stoppar, t.ex. en dörr per vägg. */
  blockingMessage?: string;
}

/**
 * Det nya objektet som `addProposedChild` skulle lägga till. Räknas vid sidan
 * av (`proposalWorker`), så att ett tryck bara behöver lägga in det.
 */
export function prepareChild(design: Design, domain: Domain, request: ChildRequest, resolveLabel?: (key: string) => string): PreparedChild {
  const proposal = proposeChild(design, domain, request, resolveLabel);
  if (proposal.violations.length > 0) return { blockingMessage: proposal.blockingMessage };
  const startingChildren = findObjectType(domain, request.objectTypeId).startsWith ?? [];
  const withStarting = startingChildren.reduce(
    (current, starting) => {
      const child = proposeChild(current, domain, { parentId: proposal.instance.id, socketId: starting.socketId, objectTypeId: starting.objectTypeId });
      return child.violations.length > 0 ? current : addProposedInstance(current, proposal.instance.id, child.instance);
    },
    addProposedInstance(design, request.parentId, proposal.instance),
  );
  return { instance: findInstance(withStarting.root, proposal.instance.id) };
}

/** Designen med ett färdigt förslag inlagt under föräldern. */
export function addProposedInstance(design: Design, parentId: string, instance: Instance): Design {
  return { ...design, root: addChildInstance(design.root, parentId, instance) };
}
