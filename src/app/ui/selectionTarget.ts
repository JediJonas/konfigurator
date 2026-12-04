import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { FocusedInstance, SocketRef } from '../state/designStore';
import { findChosenGroupSocket, listGroupSockets } from './panelWalls';
import { isShownUnderParent } from './socketSelection';

/** Det som snabbvalen i 3D-vyn gäller: ett objekt, t.ex. ett fönster, eller en vägg eller ett takfall. */
export type SelectionTarget = { kind: 'object'; entry: PlacedInstance } | { kind: 'socket'; entry: PlacedInstance; socket: Socket };

interface SelectionState {
  selectedSocket?: SocketRef;
  focusedInstance?: FocusedInstance;
  openInstanceId?: string;
  /** Falskt efter ett tryck utanför huset. */
  isOpenInstanceHighlighted?: boolean;
  selectedGroupSocket?: SocketRef;
}

/**
 * Det som är valt, i samma ordning som markeringen i 3D-vyn
 * (`describeHighlight`): fönstret, dörren eller kupan som är öppen, annars
 * väggen, annars takfallet när taket är utfällt. En vägg ges med sin första
 * kopplingspunkt, som knapparna i panelen. Platt tak och tornspiror har inga
 * takfall och ger inget.
 */
export function describeSelectionTarget(placed: readonly PlacedInstance[], selection: SelectionState): SelectionTarget | undefined {
  const { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted = true, selectedGroupSocket } = selection;
  const open = placed.find((entry) => entry.instance.id === openInstanceId);
  if (open && isShownUnderParent(open) && isOpenInstanceHighlighted) return { kind: 'object', entry: open };
  if (selectedSocket) {
    const entry = placed.find((candidate) => candidate.instance.id === selectedSocket.instanceId);
    const ownerPartId = entry?.sockets.find((socket) => socket.id === selectedSocket.socketId)?.ownerPartId;
    const socket = entry?.sockets.find((candidate) => candidate.ownerPartId === ownerPartId && !candidate.paramGroupKey);
    return entry && socket ? { kind: 'socket', entry, socket } : undefined;
  }
  const groupKey = focusedInstance?.groupKey;
  if (!groupKey || focusedInstance.instanceId !== openInstanceId || !open) return undefined;
  const socket = findChosenGroupSocket(listGroupSockets(open, [], groupKey).sockets, open.instance.id, selectedGroupSocket);
  return socket ? { kind: 'socket', entry: open, socket } : undefined;
}
