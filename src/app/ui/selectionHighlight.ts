import type { Polygon } from '../../core/geometry/polygon';
import type { Part } from '../../core/model/part';
import { isPieceOf } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { FocusedInstance, SocketRef } from '../state/designStore';
import { findChosenGroupSocket, listGroupSockets } from './panelWalls';
import { findSelectedArea } from './selectedArea';
import { isShownUnderParent } from './socketSelection';

/** Det som visas markerat i 3D-vyn. */
export interface SelectionHighlight {
  partIds: ReadonlySet<string>;
  /** Objekten vars tryckytor, t.ex. fönsterhålen, visas markerade. */
  pickInstanceIds: ReadonlySet<string>;
  /** Delarna där bara en del av ytan är markerad, t.ex. en gavel som är hopslagen med husets vägg (`findSelectedArea`). */
  areas: ReadonlyMap<string, Polygon[]>;
}

interface SelectionState {
  selectedSocket?: SocketRef;
  focusedInstance?: FocusedInstance;
  openInstanceId?: string;
  /** Falskt efter ett tryck utanför huset. */
  isOpenInstanceHighlighted?: boolean;
  /** Takfallet som knapparna under Tak lägger till på. */
  selectedGroupSocket?: SocketRef;
  /** Objekten som är markerade med Ctrl/Cmd- eller Shift-klick. */
  markedInstanceIds?: readonly string[];
}

/**
 * Vad som är valt: fönstret eller dörren som är öppen i panelen, annars väggen
 * som är vald, eller takfallet som knapparna under Tak lägger till på så
 * länge sektionen är öppen i panelen. Ett tak utan takfall, t.ex. ett platt
 * tak, markeras helt.
 */
export function describeHighlight(placed: readonly PlacedInstance[], parts: readonly Part[], selection: SelectionState): SelectionHighlight {
  const { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted = true, selectedGroupSocket, markedInstanceIds = [] } = selection;
  // Flera markerade objekt visas hela, med sina tryckytor.
  if (markedInstanceIds.length > 1) {
    const marked = new Set(markedInstanceIds);
    return { partIds: idsOf(parts.filter((part) => marked.has(part.sourceInstanceId))), pickInstanceIds: marked, areas: NO_AREAS };
  }
  // Fönstret, dörren eller kupan som är öppen går före väggen den sitter på, som står kvar vald.
  const open = placed.find((entry) => entry.instance.id === openInstanceId);
  if (open && isShownUnderParent(open) && isOpenInstanceHighlighted) {
    return {
      partIds: idsOf(parts.filter((part) => part.sourceInstanceId === open.instance.id)),
      pickInstanceIds: new Set([open.instance.id]),
      areas: NO_AREAS,
    };
  }
  // En vägg på en annan sektion än den som är öppen hör till förra valet, t.ex. väggen man lade till sektionen på; den öppna sektionen får ramen (`describeSectionOutline`).
  const isSocketOnOtherSection = open !== undefined && !isShownUnderParent(open) && selectedSocket?.instanceId !== open.instance.id;
  if (selectedSocket && !isSocketOnOtherSection) {
    const ownerPartId = placed
      .find((entry) => entry.instance.id === selectedSocket.instanceId)
      ?.sockets.find((socket) => socket.id === selectedSocket.socketId)?.ownerPartId;
    return highlightWall(parts, ownerPartId);
  }
  const groupKey = focusedInstance?.groupKey;
  if (groupKey && focusedInstance.instanceId === openInstanceId) {
    const section = placed.find((entry) => entry.instance.id === openInstanceId);
    const groupSockets = section ? listGroupSockets(section, [], groupKey).sockets : [];
    const ownerPartId = findChosenGroupSocket(groupSockets, openInstanceId, selectedGroupSocket)?.ownerPartId;
    const inGroup = parts.filter((part) => part.sourceInstanceId === openInstanceId && part.paramGroupKey === groupKey);
    return ownerPartId ? highlightWall(inGroup, ownerPartId) : { partIds: idsOf(inGroup), pickInstanceIds: NO_IDS, areas: NO_AREAS };
  }
  return { partIds: NO_IDS, pickInstanceIds: NO_IDS, areas: NO_AREAS };
}

/** Väggen eller takfallet `ownerPartId` med alla sina bitar, och på en hopslagen del bara dess område. */
function highlightWall(parts: readonly Part[], ownerPartId: string | undefined): SelectionHighlight {
  if (ownerPartId === undefined) return { partIds: NO_IDS, pickInstanceIds: NO_IDS, areas: NO_AREAS };
  const pieces = parts.filter((part) => isPieceOf(part, ownerPartId));
  const areas = new Map(
    pieces.flatMap((part) => {
      const area = findSelectedArea(part, ownerPartId);
      return area ? [[part.id, area] as const] : [];
    }),
  );
  return { partIds: idsOf(pieces), pickInstanceIds: NO_IDS, areas };
}

const NO_IDS: ReadonlySet<string> = new Set();
const NO_AREAS: ReadonlyMap<string, Polygon[]> = new Map();

function idsOf(parts: readonly Part[]): Set<string> {
  return new Set(parts.map((part) => part.id));
}
