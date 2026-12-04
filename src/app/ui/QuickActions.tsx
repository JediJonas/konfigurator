import { useEffect, useRef, useState } from 'react';
import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { activeDomain, translate } from '../activeDomain';
import { useWallProposals } from '../rules/useWallProposals';
import { listWallObjectTypes } from '../rules/wallProposals';
import { useDesignStore } from '../state/designStore';
import { ConfirmAction } from './ConfirmAction';
import { isTextEntry } from './historyShortcut';
import { nameInstance } from './instanceNames';
import { readQuickActionShortcut } from './quickActionShortcut';
import type { SelectionTarget } from './selectionTarget';
import { uiStrings } from './strings.sv';

/** Hur länge meddelandet om en kopia eller en inklistring som inte rymdes står kvar. */
const STATUS_DURATION_MS = 4000;

/**
 * Snabbval nertill i 3D-vyn för det som är valt (ägarens önskan): på en vägg
 * + Sektion, + Fönster och + Dörr, på ett takfall + Takkupa och + Skorsten,
 * och Klistra in när det som kopierats kan sitta där. På ett fönster, en dörr,
 * en kupa, en skorsten och en sektion Kopiera och Ta bort (ägarens önskan:
 * likadant för alla objekt; en sektion kopieras t.ex. för en borg med flera
 * torn). Sektionen som står på fatet går inte att ta bort. Samma knappar finns
 * i panelen, utom Kopiera och Klistra in; här slipper man leta efter dem.
 */
export function QuickActions({ target }: { target: SelectionTarget | undefined }) {
  const { design, removeChild, copiedInstance, copyInstance, pasteInto } = useDesignStore();
  // Ett nytt objekt varje gång, så att samma text visas igen och tiden börjar om.
  const [status, setStatus] = useState<{ text: string }>();
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(undefined), STATUS_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [status]);
  const showStatus = (text: string) => setStatus({ text });
  const copiedType = copiedInstance ? activeDomain.objectTypes.find((objectType) => objectType.id === copiedInstance.type) : undefined;
  const pasteSocket = target?.kind === 'socket' && copiedType && listWallObjectTypes(activeDomain, target.entry, target.socket).includes(copiedType) ? target.socket : undefined;
  const copiedName = copiedType ? translate(copiedType.labelKey) : '';
  const actions = {
    remove: target?.kind === 'object' || (target?.kind === 'section' && target.isRemovable) ? target.entry.instance.id : undefined,
    copy:
      target && target.kind !== 'socket'
        ? () => {
            copyInstance(target.entry.instance.id);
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
  if (!target) return null;
  const { entry } = target;
  const name = target.kind !== 'socket' ? nameInstance(design.root, entry.instance.id) : translate(target.socket.labelKey);
  // Ett takfall visas som "Tak", som i panelen (ägarens val); skärmläsaren får takfallets namn.
  const groupName = target.kind === 'socket' && target.socket.paramGroupKey ? translate(target.socket.paramGroupKey) : undefined;
  const shownName = groupName ?? name;
  const sockets = target.kind === 'object' ? entry.sockets : target.kind === 'socket' ? [target.socket] : [];
  return (
    <>
      <div className="quick-actions" role="toolbar" aria-label={uiStrings.quickActions(groupName ? `${groupName}, ${name}` : name)}>
        <span className="quick-actions-name" aria-hidden="true">
          {shownName}
        </span>
        {sockets.map((socket) => (
          <AddButtons key={socket.id} entry={entry} socket={socket} />
        ))}
        {actions.paste ? (
          <button type="button" className="quick-action" aria-label={uiStrings.pasteLabel(copiedName)} onClick={actions.paste}>
            {uiStrings.paste}
          </button>
        ) : null}
        {actions.copy ? (
          <button type="button" className="quick-action" onClick={actions.copy}>
            {uiStrings.copy}
          </button>
        ) : null}
        {actions.remove ? (
          <ConfirmAction
            key={entry.instance.id}
            label={uiStrings.remove}
            question={uiStrings.removeQuestion(name, entry.instance.children.length > 0)}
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
  /** Objektet som Delete tar bort, efter en bekräftelse. */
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
        onClick={() =>
          addChild({
            parentId: entry.instance.id,
            socketId: socket.id,
            objectTypeId: objectType.id,
          })
        }
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
          <path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        {translate(objectType.labelKey)}
      </button>
    );
  });
}
