import { useEffect, useRef, useState } from 'react';
import type { Design } from '../../core/model/design';
import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { activeDomain, translate } from '../activeDomain';
import type { PreparedAddition } from '../state/designStore';
import { useDesignStore } from '../state/designStore';
import type { ChildRequest } from '../../core/rules/placement';
import type { WallProposalRequest, WallProposalResult, WallProposalState } from './wallProposals';
import { computeWallProposals, wallKey } from './wallProposals';

type ResultListener = (result: WallProposalResult) => void;

let worker: Worker | undefined;
const listeners = new Set<ResultListener>();
let nextRequestId = 1;

function sendRequest(request: Omit<WallProposalRequest, 'id'>): number {
  const id = nextRequestId++;
  const full = { ...request, id };
  if (typeof Worker === 'undefined') {
    // Utan räknare vid sidan av, t.ex. i en äldre webbläsare, räknas förslagen direkt.
    queueMicrotask(() => notify(computeWallProposals(full, activeDomain, translate)));
    return id;
  }
  worker ??= createWorker();
  worker.postMessage(full);
  return id;
}

function createWorker(): Worker {
  const created = new Worker(new URL('./proposalWorker.ts', import.meta.url), { type: 'module' });
  created.onmessage = (event: MessageEvent<WallProposalResult>) => notify(event.data);
  return created;
}

function notify(result: WallProposalResult) {
  for (const shared of sharedRequests.values()) if (shared.id === result.requestId) shared.result = result;
  listeners.forEach((listener) => listener(result));
}

/**
 * Senaste begäran för varje vägg, så att panelens knappar och snabbvalen i
 * 3D-vyn delar samma beräkning när de visar samma vägg i samma design.
 */
const sharedRequests = new Map<string, { design: Design; id: number; result?: WallProposalResult }>();

function requestShared(design: Design, parentId: string, socketId: string): { id: number; result?: WallProposalResult } {
  const key = wallKey(parentId, socketId);
  const known = sharedRequests.get(key);
  if (known?.design === design) return known;
  const shared = { design, id: sendRequest({ design, parentId, socketId }) };
  sharedRequests.set(key, shared);
  return shared;
}

/**
 * Objektet som workern redan har föreslagit för knappen, med designen det
 * räknades för, så att ett tryck kan lägga in det direkt i stället för att
 * räkna förslaget igen på huvudtråden. Saknas tills svaret har kommit.
 */
export function findPreparedChild(request: ChildRequest): PreparedAddition | undefined {
  const shared = sharedRequests.get(wallKey(request.parentId, request.socketId));
  const instance = shared?.result?.states.find((state) => state.objectTypeId === request.objectTypeId)?.instance;
  return shared && instance ? { basedOn: shared.design, instance } : undefined;
}

/** Lägger till ett objekt, med workerns färdiga förslag när det finns för designen som visas. */
export function useAddPreparedChild(): (request: ChildRequest) => void {
  const addChild = useDesignStore((state) => state.addChild);
  return (request) => addChild(request, findPreparedChild(request));
}

/**
 * Vilka objekt som går att lägga till på väggen, räknade vid sidan av. Medan
 * en ny beräkning pågår gäller de senast kända, och innan någon är känd räknas
 * alla som möjliga; ett tryck prövar förslaget igen och lägger inget som inte går.
 */
export function useWallProposals(entry: PlacedInstance, wall: Socket): WallProposalState[] | undefined {
  const design = useDesignStore((state) => state.design);
  const key = wallKey(entry.instance.id, wall.id);
  const [known, setKnown] = useState<{ key: string; states: WallProposalState[] } | undefined>(undefined);
  const requestId = useRef(0);

  useEffect(() => {
    const listener: ResultListener = (result) => {
      if (result.requestId === requestId.current) setKnown({ key: result.wallKey, states: result.states });
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    requestId.current = requestShared(design, entry.instance.id, wall.id).id;
  }, [design, entry.instance.id, wall.id]);

  // Har en annan knapprad redan fått svaret för samma vägg och design gäller det direkt.
  const shared = sharedRequests.get(key);
  if (shared?.design === design && shared.result) return shared.result.states;
  return known?.key === key ? known.states : undefined;
}
