import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { activeDomain, translate } from '../activeDomain';
import { useWallProposals } from '../rules/useWallProposals';
import { listWallObjectTypes } from '../rules/wallProposals';
import { useDesignStore } from '../state/designStore';
import { ConfirmAction } from './ConfirmAction';
import { nameInstance } from './instanceNames';
import type { SelectionTarget } from './selectionTarget';
import { uiStrings } from './strings.sv';

/**
 * Snabbval nertill i 3D-vyn för det som är valt (ägarens önskan): på en vägg
 * + Sektion, + Fönster och + Dörr, på ett takfall + Takkupa och + Skorsten,
 * och på ett fönster, en dörr eller en kupa Ta bort. Samma knappar finns i
 * panelen; här slipper man leta efter dem.
 */
export function QuickActions({ target }: { target: SelectionTarget | undefined }) {
  const { design, removeChild } = useDesignStore();
  if (!target) return null;
  const { entry } = target;
  const name = target.kind === 'object' ? nameInstance(design.root, entry.instance.id) : translate(target.socket.labelKey);
  // Ett takfall visas som "Tak", som i panelen (ägarens val); skärmläsaren får takfallets namn.
  const groupName = target.kind === 'socket' && target.socket.paramGroupKey ? translate(target.socket.paramGroupKey) : undefined;
  const shownName = groupName ?? name;
  const sockets = target.kind === 'object' ? entry.sockets : [target.socket];
  return (
    <div className="quick-actions" role="toolbar" aria-label={uiStrings.quickActions(groupName ? `${groupName}, ${name}` : name)}>
      <span className="quick-actions-name" aria-hidden="true">
        {shownName}
      </span>
      {sockets.map((socket) => (
        <AddButtons key={socket.id} entry={entry} socket={socket} />
      ))}
      {target.kind === 'object' ? (
        <ConfirmAction
          key={entry.instance.id}
          label={uiStrings.remove}
          question={uiStrings.removeQuestion(name, entry.instance.children.length > 0)}
          confirmLabel={uiStrings.confirmRemove}
          onConfirm={() => removeChild(entry.instance.id)}
          className="quick-action"
        />
      ) : null}
    </div>
  );
}

/** En knapp per objekttyp som kan fästa på väggen eller takfallet; de som inte ryms går inte att trycka på. */
function AddButtons({ entry, socket }: { entry: PlacedInstance; socket: Socket }) {
  const { addChild } = useDesignStore();
  const states = useWallProposals(entry, socket);
  return listWallObjectTypes(activeDomain, entry, socket).map((objectType) => {
    const state = states?.find((candidate) => candidate.objectTypeId === objectType.id);
    return (
      <button
        key={objectType.id}
        type="button"
        className="quick-action"
        disabled={state ? !state.canAdd : false}
        title={state?.canAdd === false ? state.blockingMessage : undefined}
        onClick={() => addChild({ parentId: entry.instance.id, socketId: socket.id, objectTypeId: objectType.id })}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
          <path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        {translate(objectType.labelKey)}
      </button>
    );
  });
}
