import { useEffect, useRef, useState } from 'react';
import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { activeDomain, translate } from '../activeDomain';
import { useAddPreparedChild, useWallProposals } from '../rules/useWallProposals';
import { listWallObjectTypes } from '../rules/wallProposals';
import { useSeenHints } from '../state/seenHints';
import { useShallow } from 'zustand/react/shallow';
import { useDesignStore } from '../state/designStore';
import { ConfirmAction } from './ConfirmAction';
import { isTextEntry } from './historyShortcut';
import { nameInstance } from './instanceNames';
import { nameGroupSide } from '../../core/export/partNames';
import { AddIcon, CopyIcon, PasteIcon, RemoveIcon } from './quickActionIcons';
import { NOTICE_VISIBLE_MS } from './noticeTiming';
import { readQuickActionShortcut } from './quickActionShortcut';
import type { MarkedTarget, SelectionTarget } from './selectionTarget';
import { listCopyableIds } from './selectionTarget';
import { uiStrings } from './strings.sv';

/**
 * Snabbval nertill i 3D-vyn för det som är valt (ägarens önskan): på en vägg
 * + Sektion, + Fönster och + Dörr, på ett takfall + Takkupa och + Skorsten,
 * och Klistra in när det som kopierats kan sitta där. På ett fönster, en dörr,
 * en kupa, en skorsten och en sektion Kopiera och Ta bort (ägarens önskan:
 * likadant för alla objekt; en sektion kopieras t.ex. för en borg med flera
 * torn). Sektionen som står på fatet går inte att ta bort. Samma knappar finns
 * i panelen, utom Kopiera och Klistra in; här slipper man leta efter dem.
 * Med flera markerade objekt finns Ta bort, som tar bort alla, även olika
 * sorter, och Kopiera när de sitter på samma vägg eller takfall (ägarens val).
 */
export function QuickActions({ target, marked }: { target: SelectionTarget | undefined; marked?: readonly MarkedTarget[] }) {
  const { design, removeChild, removeChildren, copiedInstances, copyInstances, pasteInto } = useDesignStore(
    useShallow(({ design, removeChild, removeChildren, copiedInstances, copyInstances, pasteInto }) => ({
      design,
      removeChild,
      removeChildren,
      copiedInstances,
      copyInstances,
      pasteInto,
    })),
  );
  // Ett nytt objekt varje gång, så att samma text visas igen och tiden börjar om.
  const [status, setStatus] = useState<{ text: string }>();
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(undefined), NOTICE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [status]);
  const showStatus = (text: string) => setStatus({ text });
  const copiedTypes = copiedInstances.map((copied) => activeDomain.objectTypes.find((objectType) => objectType.id === copied.type));
  const fittingTypes = target?.kind === 'socket' ? listWallObjectTypes(activeDomain, target.entry, target.socket) : [];
  const pasteSocket =
    target?.kind === 'socket' && copiedTypes.length > 0 && copiedTypes.every((copiedType) => copiedType && fittingTypes.includes(copiedType))
      ? target.socket
      : undefined;
  const copiedName = copiedTypes.length === 1 && copiedTypes[0] ? translate(copiedTypes[0].labelKey) : uiStrings.copiedGroup;
  // Sektionen på fatet går inte att ta bort, och ett objekt i ett annat markerat följer med det.
  const removableIds = marked
    ?.filter((candidate) => (candidate.kind === 'object' || candidate.isRemovable) && !candidate.isInsideMarked)
    .map((candidate) => candidate.entry.instance.id);
  const copyableIds = marked ? listCopyableIds(marked) : undefined;
  const actions = marked
    ? {
        remove: removableIds && removableIds.length > 0 ? removableIds.join(',') : undefined,
        // Ctrl/Cmd+C säger varför det inte går, så att man inte klistrar in något som kopierades förut.
        copy: copyableIds
          ? () => {
              copyInstances(copyableIds);
              showStatus(uiStrings.copiedMany(uiStrings.markedNames(copyableIds.map((instanceId) => nameInstance(design.root, instanceId)))));
            }
          : () => showStatus(uiStrings.cannotCopyMarked),
      }
    : {
        remove: target?.kind === 'object' || (target?.kind === 'section' && target.isRemovable) ? target.entry.instance.id : undefined,
        copy:
          target && target.kind !== 'socket'
            ? () => {
                copyInstances([target.entry.instance.id]);
                showStatus(uiStrings.copied(nameInstance(design.root, target.entry.instance.id)));
              }
            : undefined,
        paste:
          target && pasteSocket
            ? () => {
                if (
                  !pasteInto({
                    parentId: target.entry.instance.id,
                    socketId: pasteSocket.id,
                  })
                )
                  showStatus(uiStrings.pasteFailed(copiedName));
              }
            : undefined,
      };
  const removeRequest = useQuickActionKeys(actions);
  if (marked) {
    const names = marked.map((candidate) => nameInstance(design.root, candidate.entry.instance.id));
    const removedNames = (removableIds ?? []).map((instanceId) => nameInstance(design.root, instanceId));
    const markedName = uiStrings.markedNames(names);
    return (
      <>
        <div className="quick-actions" role="toolbar" aria-label={uiStrings.quickActions(markedName)}>
          <span className="quick-actions-name" aria-hidden="true">
            {markedName}
          </span>
          {copyableIds ? (
            <button type="button" className="quick-action" onClick={actions.copy}>
              <CopyIcon />
              {uiStrings.copy}
            </button>
          ) : null}
          {removableIds && actions.remove ? (
            <ConfirmAction
              key={actions.remove}
              label={uiStrings.remove}
              icon={<RemoveIcon />}
              question={uiStrings.removeMarkedQuestion(removedNames)}
              confirmLabel={uiStrings.confirmRemove}
              onConfirm={() => removeChildren(removableIds)}
              className="quick-action"
              confirmRequest={removeRequest}
            />
          ) : null}
        </div>
        <p className="quick-actions-status" role="status">
          {status?.text}
        </p>
      </>
    );
  }
  if (!target) return null;
  const { entry } = target;
  const name = target.kind !== 'socket' ? nameInstance(design.root, entry.instance.id) : translate(target.socket.labelKey);
  // Ett takfall visas med taket och sitt namn, t.ex. Tak sida 2 (ägarens val).
  const groupName = target.kind === 'socket' && target.socket.paramGroupKey ? translate(target.socket.paramGroupKey) : undefined;
  const shownName = groupName ? nameGroupSide(groupName, name) : name;
  const sockets = target.kind === 'object' ? entry.sockets : target.kind === 'socket' ? [target.socket] : [];
  return (
    <>
      <div className="quick-actions" role="toolbar" aria-label={uiStrings.quickActions(shownName)}>
        <span className="quick-actions-name" aria-hidden="true">
          {shownName}
        </span>
        {sockets.map((socket) => (
          <AddButtons key={socket.id} entry={entry} socket={socket} />
        ))}
        {actions.paste ? (
          <button type="button" className="quick-action" aria-label={uiStrings.pasteLabel(copiedName)} onClick={actions.paste}>
            <PasteIcon />
            {uiStrings.paste}
          </button>
        ) : null}
        {actions.copy ? (
          <button type="button" className="quick-action" onClick={actions.copy}>
            <CopyIcon />
            {uiStrings.copy}
          </button>
        ) : null}
        {actions.remove ? (
          <ConfirmAction
            key={entry.instance.id}
            label={uiStrings.remove}
            icon={<RemoveIcon />}
            question={uiStrings.removeQuestion(name)}
            confirmLabel={uiStrings.confirmRemove}
            onConfirm={() => removeChild(entry.instance.id)}
            className="quick-action"
            confirmRequest={removeRequest}
          />
        ) : null}
      </div>
      <p className="quick-actions-status" role="status">
        {status?.text}
      </p>
    </>
  );
}

interface QuickActionHandlers {
  /** Objektet som Delete tar bort, efter en bekräftelse; flera markerade som id:n med komma emellan. */
  remove?: string;
  copy?: () => void;
  paste?: () => void;
}

/**
 * Delete, Ctrl/Cmd+C och Ctrl/Cmd+V för det som är markerat, utom i ett
 * textfält, när text är markerad på sidan eller när en dialog är öppen.
 * Ger antalet tryck på Delete för objektet; räkningen börjar om när ett annat
 * objekt väljs, så att frågan inte visas av sig själv för det.
 */
function useQuickActionKeys(handlers: QuickActionHandlers): number {
  const [request, setRequest] = useState({
    instanceId: handlers.remove,
    count: 0,
  });
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = readQuickActionShortcut(event);
      if (!action || isTextEntry(event.target) || document.querySelector('dialog[open]')) return;
      const { remove, copy, paste } = latest.current;
      if (action === 'remove' && remove) {
        event.preventDefault();
        setRequest((current) => ({
          instanceId: remove,
          count: current.instanceId === remove ? current.count + 1 : 1,
        }));
      } else if (action === 'copy' && copy && !window.getSelection()?.toString()) {
        event.preventDefault();
        copy();
      } else if (action === 'paste' && paste) {
        event.preventDefault();
        paste();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return request.instanceId === handlers.remove ? request.count : 0;
}

/** En knapp per objekttyp som kan fästa på väggen eller takfallet; de som inte ryms går inte att trycka på. */
function AddButtons({ entry, socket }: { entry: PlacedInstance; socket: Socket }) {
  const addPrepared = useAddPreparedChild();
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
        onClick={() => {
          useSeenHints.getState().markHintSeen('quickAdd');
          addPrepared({ parentId: entry.instance.id, socketId: socket.id, objectTypeId: objectType.id });
        }}
      >
        <AddIcon />
        {translate(objectType.labelKey)}
      </button>
    );
  });
}
