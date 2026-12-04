import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { FocusedInstance, SocketRef } from '../state/designStore';
import { findChosenGroupSocket, listGroupSockets } from './panelWalls';
import { isShownUnderParent } from './socketSelection';

/**
 * Det som snabbvalen i 3D-vyn gäller: ett objekt, t.ex. ett fönster, en
 * sektion, eller en vägg eller ett takfall.
 */
export type SelectionTarget =
  | { kind: 'object'; entry: PlacedInstance }
  | { kind: 'section'; entry: PlacedInstance; isRemovable: boolean }
  | { kind: 'socket'; entry: PlacedInstance; socket: Socket };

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
 * takfall och ger inget. Står man på en sektion ges sektionen, så att den kan
 * kopieras och tas bort som ett fönster (ägarens önskan), även efter ett tryck
 * utanför huset, eftersom den fortfarande är det man står på i panelen. Den
 * första sektionen på fatet går inte att ta bort.
 */
export function describeSelectionTarget(placed: readonly PlacedInstance[], selection: SelectionState): SelectionTarget | undefined {
  const { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted = true, selectedGroupSocket } = selection;
  const open = placed.find((entry) => entry.instance.id === openInstanceId);
  if (open && isShownUnderParent(open) && isOpenInstanceHighlighted) return { kind: 'object', entry: open };
  // En vägg på en annan sektion än den som är öppen hör till förra valet, t.ex. väggen man lade till en sektion på.
  if (selectedSocket && (!open || selectedSocket.instanceId === open.instance.id)) {
    const entry = placed.find((candidate) => candidate.instance.id === selectedSocket.instanceId);
    const ownerPartId = entry?.sockets.find((socket) => socket.id === selectedSocket.socketId)?.ownerPartId;
    const socket = entry?.sockets.find((candidate) => candidate.ownerPartId === ownerPartId && !candidate.paramGroupKey);
    return entry && socket ? { kind: 'socket', entry, socket } : undefined;
  }
  if (!open) return undefined;
  const groupKey = focusedInstance?.groupKey;
  if (!groupKey) return isShownUnderParent(open) ? undefined : { kind: 'section', entry: open, isRemovable: isRemovableSection(placed, open) };
  if (focusedInstance.instanceId !== openInstanceId) return undefined;
  const socket = findChosenGroupSocket(listGroupSockets(open, [], groupKey).sockets, open.instance.id, selectedGroupSocket);
  return socket ? { kind: 'socket', entry: open, socket } : undefined;
}

/** En sektion som sitter på en annan; sektionen som står direkt på fatet (roten) går inte att ta bort, som i panelen. */
function isRemovableSection(placed: readonly PlacedInstance[], entry: PlacedInstance): boolean {
  const parent = placed.find((candidate) => candidate.instance.id === entry.parentId);
  return parent?.parentId !== undefined;
}
