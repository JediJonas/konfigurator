import { useEffect, useId, useRef, useState } from 'react';
import { findOutermostNested, findStartingOpenId, groupPanelEntries, listOpenChain } from './panelEntries';
import { followId, useOpenInstance } from './useOpenInstance';
import type { RefObject } from 'react';
import { buildDrawingPages } from '../../core/export/drawingDocument';
import { PAPER_FORMATS } from '../../core/layout/paper';
import type { DesignEvaluation } from '../../core/rules/evaluateDesign';
import { hasErrors } from '../../core/rules/validateDesign';
import { downloadDrawingPdf } from '../export/downloadPdf';
import type { CaptureOverview } from '../three/OverviewCapture';
import { createDrawingRequest } from '../export/drawingRequest';
import { useViewSettings } from '../state/viewSettings';
import { useShallow } from 'zustand/react/shallow';
import { useDesignStore } from '../state/designStore';
import { useSeenHints } from '../state/seenHints';
import type { OpenPart } from './SectionSettings';
import { SectionSettings } from './SectionSettings';
import { findOwnerPartId } from './panelWalls';
import { Breadcrumb } from './Breadcrumb';
import type { Crumb } from './panelBreadcrumb';
import { isCurrentCrumb, isCurrentPlace, listCrumbs, placeOf } from './panelBreadcrumb';
import { selectCurrentItem, useCurrentItemFrame } from './currentItemFrame';
import { isShownUnderParent } from './socketSelection';
import { scrollHeadingToTop } from './scrollToHeading';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { FocusedInstance, SocketRef } from '../state/designStore';
import { useHouseNotice } from '../state/houseNotice';
import { uiStrings } from './strings.sv';
import { waitForRedraw } from './waitForRedraw';
import { DrawingSummary } from './DrawingSummary';
import type { BuildStepSummary } from './drawingSummary';

interface SettingsPanelProps {
  evaluation: DesignEvaluation;
  error?: string;
  captureOverview: RefObject<CaptureOverview | null>;
  /** Fliken Ritning: panelen visar sidornas sammanfattning i stället för husets inställningar. */
  isDrawingMode?: boolean;
  drawing?: { pages: string[]; partCount: number; steps: BuildStepSummary[] };
  onShowBuild?: () => void;
}

export function SettingsPanel({ evaluation, error, captureOverview, isDrawingMode = false, drawing, onShowBuild = () => undefined }: SettingsPanelProps) {
  const { design, paper, selectSocket, selectedSocket, selectedGroupSocket, focusedInstance, focusInstance, setOpenInstanceId, instanceIdChange } =
    useDesignStore(
      useShallow(
        ({ design, paper, selectSocket, selectedSocket, selectedGroupSocket, focusedInstance, focusInstance, setOpenInstanceId, instanceIdChange }) => ({
          design,
          paper,
          selectSocket,
          selectedSocket,
          selectedGroupSocket,
          focusedInstance,
          focusInstance,
          setOpenInstanceId,
          instanceIdChange,
        }),
      ),
    );
  // Id:n som byttes i senaste ändringen, t.ex. S3 → S2 när S2 togs bort, så att samma objekt står öppet.
  const idChange = instanceIdChange?.design === design ? instanceIdChange : undefined;
  const houseCount = useDesignStore((state) => state.houseCount);
  // Öppnades appen med en länk står ingen sektion öppen och inget är markerat.
  const [isOpenedFromLink] = useState(() => useHouseNotice.getState().notice === 'linkOpened');
  const [isExpanded, setIsExpanded] = useState(false);
  const [pdfState, setPdfState] = useState<'idle' | 'working' | 'failed'>('idle');
  const contentId = useId();
  const rootId = design.root.id;
  const canDownload = !error && !hasErrors(evaluation.violations);
  const instanceEntries = evaluation.placed.filter((entry) => entry.parentId !== undefined);
  const panelEntries = groupPanelEntries(evaluation.placed);
  // Varje nytt val av vägg räknas, även på samma objekt, och varje tryck på ett fönster.
  const focus = selectedSocket
    ? { instanceId: selectedSocket.instanceId, key: `${selectedSocket.instanceId}/${selectedSocket.socketId}#${selectedSocket.count ?? 0}` }
    : focusedInstance
      ? { instanceId: focusedInstance.instanceId, key: `${focusedInstance.instanceId}#${focusedInstance.count}` }
      : undefined;
  const openInstance = useOpenInstance(
    instanceEntries.map((entry) => entry.instance.id),
    focus,
    idChange,
    { startingOpenId: isOpenedFromLink ? undefined : findStartingOpenId(evaluation.placed), houseKey: houseCount },
  );
  const openInstanceId = openInstance.openId;
  // 3D-vyn markerar fönstret eller dörren som är öppen i panelen.
  useEffect(() => setOpenInstanceId(openInstanceId), [openInstanceId, setOpenInstanceId]);
  const openLeaf = instanceEntries.find((entry) => entry.instance.id === openInstanceId && isShownUnderParent(entry));
  // Kupan runt ett öppet fönster är också utfälld.
  const openChain = listOpenChain(evaluation.placed, openInstanceId);
  const [storedPart, setStoredPart] = useState<{ instanceId?: string; part: OpenPart }>({ part: {} });
  const [knownIdChange, setKnownIdChange] = useState(idChange);
  if (idChange !== knownIdChange) {
    setKnownIdChange(idChange);
    if (idChange) setStoredPart({ instanceId: followId(storedPart.instanceId, idChange), part: storedPart.part });
  }
  // Hus är valt, t.ex. efter ett tryck utanför huset: allt fälls ihop, som med Hus i brödsmulan.
  const houseSelectCount = useDesignStore((state) => state.houseSelectCount);
  const selectHouse = useDesignStore((state) => state.selectHouse);
  const [knownHouseSelectCount, setKnownHouseSelectCount] = useState(houseSelectCount);
  if (houseSelectCount !== knownHouseSelectCount) {
    setKnownHouseSelectCount(houseSelectCount);
    setStoredPart({ part: {} });
    openInstance.open(undefined);
  }
  const contentRef = useRef<HTMLDivElement>(null);
  // Trycker man på en vägg, ett tak eller ett fönster fälls det ut i panelen. Arket i mobilen fälls inte upp av sig självt (ägarens val); man visar och döljer det med knappen.
  const focusKey = focus?.key;
  const [knownFocusKey, setKnownFocusKey] = useState(focusKey);
  if (focusKey !== knownFocusKey) {
    setKnownFocusKey(focusKey);
    const focusedPart = describeFocusedPart(evaluation.placed, selectedSocket, focusedInstance);
    if (focusedPart) setStoredPart(focusedPart);
  }
  // Ett öppet fönster eller en öppen dörr håller sin vägg utfälld, och en öppen takkupa, eller fönstret i den, taket.
  const openPart = openLeaf ? describeNestedPart(evaluation.placed, openLeaf) : storedPart;
  const focusedInstanceId = focus?.instanceId;
  const focusedGroupKey = selectedSocket
    ? findOwnerPartId(
        evaluation.placed.find((entry) => entry.instance.id === selectedSocket.instanceId),
        selectedSocket.socketId,
      )
    : focusedInstance?.groupKey;
  // Är arket i mobilen nerfällt rullar panelen först när man fäller upp det, till det man tryckte på eller lade till senast.
  const pendingScrollRef = useRef<() => void>(undefined);
  function scrollWhenShown(scroll: () => void) {
    const content = contentRef.current;
    if (content && content.offsetParent === null) pendingScrollRef.current = scroll;
    else {
      pendingScrollRef.current = undefined;
      scroll();
    }
  }
  useEffect(() => {
    if (!isExpanded || !pendingScrollRef.current) return;
    const scroll = pendingScrollRef.current;
    pendingScrollRef.current = undefined;
    scroll();
  }, [isExpanded]);
  useEffect(() => {
    if (!focusKey || !focusedInstanceId) return;
    scrollWhenShown(() => {
      const section = contentRef.current?.querySelector(`[data-instance-id="${CSS.escape(focusedInstanceId)}"]`);
      // Trycker man på en vägg, taket, ett fönster eller en dörr rullar panelen så att rubriken står överst.
      const group = focusedGroupKey ? section?.querySelector(`[data-group-key="${CSS.escape(focusedGroupKey)}"]`) : undefined;
      const heading = group ?? section;
      if (heading) scrollHeadingToTop(heading);
    });
  }, [focusKey, focusedInstanceId, focusedGroupKey]);
  // Ett nytt objekt, t.ex. en sektion eller ett fönster, öppnas och rullas fram så att rubriken står överst.
  const added = openInstance.added;
  useEffect(() => {
    if (!added) return;
    scrollWhenShown(() => {
      const section = contentRef.current?.querySelector(`[data-instance-id="${CSS.escape(added.instanceId)}"]`);
      if (section) scrollHeadingToTop(section);
    });
  }, [added]);

  /** Fäller ut en vägg eller taket och markerar det i 3D-vyn, eller fäller ihop det. En sak i taget. */
  function togglePart(entry: PlacedInstance, part: OpenPart) {
    const instanceId = entry.instance.id;
    setStoredPart({ instanceId, part });
    openInstance.open(instanceId);
    const wall = part.wallPartId ? entry.sockets.find((socket) => socket.ownerPartId === part.wallPartId) : undefined;
    if (wall) selectSocket({ instanceId, socketId: wall.id });
    else if (part.groupKey) focusInstance(instanceId, part.groupKey);
    else selectSocket(undefined);
  }

  /** Fönster och dörrar fälls ut ett i taget; fälls ett ihop står väggen kvar öppen. */
  function toggleNested(child: PlacedInstance) {
    if (!openInstance.isOpen(child.instance.id)) return openInstance.open(child.instance.id);
    if (child.parentId) openInstance.open(child.parentId);
    setStoredPart(describeNestedPart(evaluation.placed, child));
  }

  /** Går tillbaka till ett led i brödsmulan: huset fäller ihop allt, sektionen fäller ihop väggar och tak. */
  function chooseCrumb(crumb: Crumb) {
    if (crumb.kind === 'house') return selectHouse();
    const entry = evaluation.placed.find((candidate) => candidate.instance.id === crumb.instanceId);
    if (!entry) return;
    if (crumb.kind === 'place') return togglePart(entry, crumb.place);
    if (isShownUnderParent(entry)) return openInstance.open(crumb.instanceId);
    selectSocket(undefined);
    setStoredPart({ instanceId: crumb.instanceId, part: {} });
    openInstance.open(crumb.instanceId);
  }

  const houseName = useDesignStore((state) => state.houseName);
  const isRecipeIncluded = useViewSettings((state) => state.isRecipeIncluded);
  const crumbs = listCrumbs(evaluation.placed, openInstanceId, openPart, selectedGroupSocket);
  useCurrentItemFrame(contentRef, selectCurrentItem(crumbs));

  async function handleDownload() {
    setPdfState('working');
    try {
      // Den valda väggen visas i en annan färg och ska inte synas i ritningens översiktsbild.
      selectSocket(undefined);
      await waitForRedraw();
      const request = createDrawingRequest({
        design,
        parts: evaluation.parts,
        placed: evaluation.placed,
        paper: PAPER_FORMATS[paper],
        overviewImage: captureOverview.current?.(),
        houseName,
        isRecipeIncluded,
      });
      await downloadDrawingPdf(buildDrawingPages(request), PAPER_FORMATS[paper], uiStrings.pdfFileName);
      setPdfState('idle');
    } catch (pdfError) {
      console.error(pdfError);
      setPdfState('failed');
    }
  }

  return (
    <aside className="panel" data-expanded={isExpanded} data-mode={isDrawingMode ? 'drawing' : 'build'} aria-label={uiStrings.settings}>
      <button
        type="button"
        className="sheet-handle"
        aria-expanded={isExpanded}
        aria-controls={contentId}
        onClick={() => {
          if (!isExpanded) useSeenHints.getState().markHintSeen('sheet');
          setIsExpanded(!isExpanded);
        }}
      >
        {isExpanded ? uiStrings.hideConfiguration : uiStrings.showConfiguration}
      </button>
      {isDrawingMode ? null : <Breadcrumb crumbs={crumbs} root={design.root} onChoose={chooseCrumb} />}
      {isDrawingMode ? (
        <div className="panel-content" id={contentId}>
          {drawing ? (
            <DrawingSummary
              pageCount={drawing.pages.length}
              partCount={drawing.partCount}
              steps={drawing.steps}
              hasErrors={!canDownload}
              onShowBuild={onShowBuild}
            />
          ) : (
            <p className="design-error" role="alert">
              {uiStrings.invalidDesign} {error}
            </p>
          )}
        </div>
      ) : null}
      <div className="panel-content" id={isDrawingMode ? undefined : contentId} ref={contentRef} hidden={isDrawingMode}>
        {panelEntries.map(({ entry, nested }) => {
          const isOpen = openInstance.isOpen(entry.instance.id) || nested.some((child) => openInstance.isOpen(child.instance.id));
          const shownIds = new Set([entry.instance.id, ...nested.map((child) => child.instance.id)]);
          return (
            <SectionSettings
              key={entry.instance.id}
              entry={entry}
              nested={nested}
              isRemovable={entry.parentId !== rootId}
              isOpen={isOpen}
              onToggle={() => {
                // Står man på något i sektionen väljer ett tryck på rubriken sektionen; nästa tryck fäller ihop den (ägarens önskan).
                if (isOpen && !isCurrentCrumb(crumbs, entry.instance.id)) return chooseCrumb({ kind: 'instance', instanceId: entry.instance.id });
                // Väggen som var markerad hör till den förra sektionen.
                selectSocket(undefined);
                openInstance.toggle(entry.instance.id);
              }}
              violations={evaluation.violations.filter((violation) => shownIds.has(violation.instanceId))}
              openPart={openPart.instanceId === entry.instance.id ? openPart.part : {}}
              onTogglePart={(part) => {
                // Står man på ett fönster eller en kupa väljer ett tryck på väggen eller Tak den, i stället för att fälla ihop den.
                const isClosing = !part.wallPartId && !part.groupKey;
                const isOwnPartOpen = openPart.instanceId === entry.instance.id;
                if (isClosing && isOwnPartOpen && !isCurrentPlace(crumbs)) return togglePart(entry, openPart.part);
                togglePart(entry, part);
              }}
              isNestedOpen={(instanceId) => openChain.has(instanceId)}
              onToggleNested={(instanceId) => {
                const child = nested.find((candidate) => candidate.instance.id === instanceId);
                if (child) toggleNested(child);
              }}
            />
          );
        })}
        {error ? (
          <p className="design-error" role="alert">
            {uiStrings.invalidDesign} {error}
          </p>
        ) : null}
      </div>
      {/* Ritningen laddas bara ner under fliken Ritning (ägarens val). */}
      {isDrawingMode ? (
        <div className="panel-actions">
          <button type="button" className="primary-button" onClick={handleDownload} disabled={pdfState === 'working' || !canDownload}>
            {pdfState === 'working' ? uiStrings.creatingPdf : uiStrings.downloadPdf}
          </button>
          {canDownload ? null : <p className="field-hint">{uiStrings.fixErrorsFirst}</p>}
          {pdfState === 'failed' ? (
            <p className="field-error" role="alert">
              {uiStrings.pdfFailed}
            </p>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
}

/**
 * Vad ett tryck i 3D-vyn fäller ut inuti sin sektion: väggen man tryckte på,
 * taket, eller väggen som fönstret eller dörren sitter på.
 */
function describeFocusedPart(
  placed: readonly PlacedInstance[],
  selectedSocket: SocketRef | undefined,
  focusedInstance: FocusedInstance | undefined,
): { instanceId?: string; part: OpenPart } | undefined {
  if (selectedSocket) {
    const entry = placed.find((candidate) => candidate.instance.id === selectedSocket.instanceId);
    return { instanceId: selectedSocket.instanceId, part: { wallPartId: findOwnerPartId(entry, selectedSocket.socketId) } };
  }
  if (!focusedInstance) return undefined;
  if (focusedInstance.groupKey) return { instanceId: focusedInstance.instanceId, part: { groupKey: focusedInstance.groupKey } };
  const leaf = placed.find((candidate) => candidate.instance.id === focusedInstance.instanceId);
  return leaf && isShownUnderParent(leaf) ? describeNestedPart(placed, leaf) : undefined;
}

/** Sektionen och det som fälls ut i den runt ett objekt under den, även runt fönstret i en takkupa. */
function describeNestedPart(placed: readonly PlacedInstance[], entry: PlacedInstance): { instanceId?: string; part: OpenPart } {
  const outermost = findOutermostNested(placed, entry);
  return { instanceId: outermost.parentId, part: placeOf(outermost) };
}
