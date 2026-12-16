import { useEffect, useMemo, useRef, useState } from 'react';
import { buildDrawingPages } from '../../core/export/drawingDocument';
import { PAPER_FORMATS } from '../../core/layout/paper';
import { createDrawingRequest } from '../export/drawingRequest';
import type { OverviewImage } from '../three/OverviewCapture';
import type { Part } from '../../core/model/part';
import { useDesignView } from '../rules/useDesignView';
import { activeDomain, translate } from '../activeDomain';
import { listWallObjectTypes } from '../rules/wallProposals';
import { useDesignStore } from '../state/designStore';
import type { HintId } from '../state/seenHints';
import { useSeenHints } from '../state/seenHints';
import { useViewSettings } from '../state/viewSettings';
import { DesignView } from '../three/DesignView';
import type { FitView } from '../three/DesignView';
import type { CaptureOverview } from '../three/OverviewCapture';
import { ViewportProbe } from '../device/ViewportProbe';
import { listPickAreas } from '../three/pickAreas';
import { describeHighlight } from './selectionHighlight';
import { findGroupSocketOwning, findLeafInstanceOf, findSocketOwnedBy } from './socketSelection';
import { HistoryButtons } from './HistoryButtons';
import { ToolbarActions } from './ToolbarActions';
import { SettingsPanel } from './SettingsPanel';
import { ViolationSummary } from './ViolationSummary';
import { HouseNotice } from './HouseNotice';
import { ChristmasGreeting } from './ChristmasGreeting';
import { DrawingPreview } from './DrawingPreview';
import { summarizeDrawing } from './drawingSummary';
import type { AppMode } from './ModeTabs';
import { ModeTabs } from './ModeTabs';
import { waitForRedraw } from './waitForRedraw';
import { QuickActions } from './QuickActions';
import { useArrowKeySteps } from './useArrowKeySteps';
import { describeMarkedTargets, describeSelectionTarget } from './selectionTarget';
import { describeSectionOutline } from './sectionOutline';
import { chooseViewportHint } from './viewportHint';
import { uiStrings } from './strings.sv';
import { Focus } from 'lucide-react';

const VIEWPORT_HINT_TEXTS: Record<HintId, string> = {
  view: uiStrings.viewHint,
  pick: uiStrings.pickHint,
  quickAdd: uiStrings.quickAddHint,
  sheet: uiStrings.sheetHint,
  arrowMove: uiStrings.arrowMoveHint,
  arrowResize: uiStrings.arrowResizeHint,
};

/** Sant med mus eller styrplatta, där det oftast finns ett tangentbord; på pekskärm visas inga tips om piltangenterna. */
function hasKeyboard(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** Samma bredd som i app.css, där panelen blir ett ark nertill med knappen Visa konfiguration. */
const SHEET_MEDIA_QUERY = '(max-width: 48rem)';

/** Sant när panelen är ett ark som fälls upp med knappen, som i mobilen. */
function hasSheet(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(SHEET_MEDIA_QUERY).matches;
}

export function App() {
  const design = useDesignStore((state) => state.design);
  const viewRequest = useDesignStore((state) => state.viewRequest);
  const selectedSocket = useDesignStore((state) => state.selectedSocket);
  const selectSocket = useDesignStore((state) => state.selectSocket);
  const selectHouse = useDesignStore((state) => state.selectHouse);
  const focusInstance = useDesignStore((state) => state.focusInstance);
  const focusedInstance = useDesignStore((state) => state.focusedInstance);
  const openInstanceId = useDesignStore((state) => state.openInstanceId);
  const isOpenInstanceHighlighted = useDesignStore((state) => state.isOpenInstanceHighlighted);
  const selectedGroupSocket = useDesignStore((state) => state.selectedGroupSocket);
  const markedInstanceIds = useDesignStore((state) => state.markedInstanceIds);
  const toggleMarked = useDesignStore((state) => state.toggleMarked);
  const seenHints = useSeenHints((state) => state.seen);
  const markHintSeen = useSeenHints((state) => state.markHintSeen);
  const isEdgeBeadShown = useViewSettings((state) => state.isEdgeBeadShown);
  const captureRef = useRef<CaptureOverview>(null);
  const fitRef = useRef<FitView>(null);
  const shownDesign = useDesignView(design, isEdgeBeadShown ? activeDomain.edgeBead : undefined, viewRequest.count);
  const { evaluation, error } = shownDesign;
  const pickAreas = useMemo(() => listPickAreas(evaluation.placed), [evaluation.placed]);
  const material = activeDomain.materials.find((candidate) => candidate.id === design.material.id);
  const highlight = useMemo(
    () =>
      describeHighlight(evaluation.placed, evaluation.parts, {
        selectedSocket,
        focusedInstance,
        openInstanceId,
        isOpenInstanceHighlighted,
        selectedGroupSocket,
        markedInstanceIds,
      }),
    [evaluation, selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket, markedInstanceIds],
  );

  const paper = useDesignStore((state) => state.paper);
  const houseName = useDesignStore((state) => state.houseName);
  const isRecipeIncluded = useViewSettings((state) => state.isRecipeIncluded);
  const [mode, setMode] = useState<AppMode>('build');
  const [overviewImage, setOverviewImage] = useState<OverviewImage>();
  // Sidorna räknas bara när fliken Ritning är vald, med samma underlag som PDF:en.
  const drawing = useMemo(() => {
    if (mode !== 'drawing' || error) return undefined;
    const request = createDrawingRequest({
      design,
      parts: evaluation.parts,
      placed: evaluation.placed,
      paper: PAPER_FORMATS[paper],
      overviewImage,
      houseName,
      isRecipeIncluded,
    });
    return { pages: buildDrawingPages(request), ...summarizeDrawing(request) };
  }, [mode, error, design, evaluation.parts, evaluation.placed, paper, overviewImage, houseName, isRecipeIncluded]);

  // Delarna som översiktsbilden togs av, så att den tas om när ett annat hus visas.
  const overviewPartsRef = useRef<Part[]>(undefined);

  /** Tar översiktsbilden av huset som visas, utan markering, som när PDF:en görs. */
  async function captureOverview(): Promise<OverviewImage | undefined> {
    selectSocket(undefined);
    overviewPartsRef.current = evaluation.parts;
    await waitForRedraw();
    return captureRef.current?.();
  }

  /** Byter mellan Bygg och Ritning. Översiktsbilden tas innan sidorna visas. */
  async function chooseMode(next: AppMode) {
    if (next === mode) return;
    if (next === 'drawing') setOverviewImage(await captureOverview());
    setMode(next);
  }

  // Byts huset medan Ritning är vald (Mina hus, Ångra, Börja om) tas översiktsbilden om, så att ritningen visar det öppna huset.
  useEffect(() => {
    if (mode !== 'drawing' || error || evaluation.parts === overviewPartsRef.current) return;
    let isCurrent = true;
    void captureOverview().then((image) => {
      if (isCurrent) setOverviewImage(image);
    });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- captureOverview läser bara samma tillstånd.
  }, [mode, error, evaluation.parts]);

  const selectionTarget = useMemo(
    () =>
      error
        ? undefined
        : describeSelectionTarget(evaluation.placed, { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket }),
    [error, evaluation.placed, selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket],
  );
  const markedTargets = useMemo(
    () => (error ? undefined : describeMarkedTargets(evaluation.placed, markedInstanceIds)),
    [error, evaluation.placed, markedInstanceIds],
  );
  // En vald sektion får en gul ram i 3D-vyn; flera markerade visas hela gula i stället.
  const sectionOutline = useMemo(
    () => (mode === 'build' && !markedTargets ? describeSectionOutline(evaluation.placed, shownDesign.shownParts, selectionTarget) : undefined),
    [mode, markedTargets, evaluation.placed, shownDesign.shownParts, selectionTarget],
  );
  // Under Ritning ligger sidorna över 3D-vyn, och då flyttar pilarna inget.
  useArrowKeySteps(mode === 'build' ? selectionTarget : undefined, mode === 'build' ? markedTargets : undefined);

  /**
   * Ctrl/Cmd- eller Shift-klick: lägger till objektet i markeringen eller tar
   * bort det. Var ett fönster, en dörr eller liknande valt innan börjar
   * markeringen med det; en vald vägg eller ett takfall tas inte med, eftersom
   * hela sektionen då skulle markeras med det man klickar på.
   */
  function toggleMarkedInstance(instanceId: string) {
    markHintSeen('pick');
    toggleMarked(instanceId, selectionTarget?.kind === 'object' ? selectionTarget.entry.instance.id : undefined);
  }
  const viewportHint =
    mode === 'build'
      ? chooseViewportHint(seenHints, selectionTarget, {
          hasKeyboard: hasKeyboard(),
          hasSheet: hasSheet(),
          canAddToTarget: selectionTarget?.kind === 'socket' && listWallObjectTypes(activeDomain, selectionTarget.entry, selectionTarget.socket).length > 0,
        })
      : undefined;

  /** Objektet som delen hör till, t.ex. sektionen för en vägg. */
  function findPartSource(partId: string): string | undefined {
    return evaluation.parts.find((part) => part.id === partId)?.sourceInstanceId;
  }

  return (
    <div className="app">
      <header className="toolbar">
        <div className="toolbar-title">
          {/* Domänen och husets namn i stället för appens namn (ägarens val), som i ritningens rubrik. */}
          <h1>{translate('domain.name')}</h1>
          {houseName?.trim() ? <span className="toolbar-house-name">· {houseName.trim()}</span> : null}
        </div>
        <ModeTabs mode={mode} onChoose={(next) => void chooseMode(next)} />
        <ToolbarActions />
      </header>
      <main className="workspace">
        <section className="viewport" aria-label={uiStrings.viewLabel}>
          <DesignView
            parts={shownDesign.shownParts}
            color={material?.color ?? '#a8652f'}
            captureRef={captureRef}
            fitRef={fitRef}
            viewRequest={viewRequest}
            highlight={highlight}
            sectionOutline={sectionOutline}
            onSelectPart={(partId, isAdding) => {
              // Med Ctrl, Cmd eller Shift markeras hela objektet: fönstret, dörren, kupan eller sektionen man tryckte på.
              if (isAdding) {
                const markedId = partId ? (findLeafInstanceOf(evaluation.placed, evaluation.parts, partId) ?? findPartSource(partId)) : undefined;
                if (markedId) toggleMarkedInstance(markedId);
                return;
              }
              // Ett tryck utanför huset väljer Hus, så att inget är valt i panelen eller i 3D-vyn (ägarens önskan).
              if (!partId) return selectHouse();
              markHintSeen('pick');
              // En fönsterlucka eller ett dörrblad öppnar sitt fönster eller sin dörr.
              const leafId = partId ? findLeafInstanceOf(evaluation.placed, evaluation.parts, partId) : undefined;
              if (leafId) return focusInstance(leafId);
              const part = evaluation.parts.find((candidate) => candidate.id === partId);
              const socket = findSocketOwnedBy(evaluation.placed, partId);
              // Taket öppnar takets fält på sektionen det hör till och väljer takfallet man tryckte på; en vägg väljs och öppnas i panelen.
              if (!socket && part?.paramGroupKey)
                return focusInstance(part.sourceInstanceId, part.paramGroupKey, findGroupSocketOwning(evaluation.placed, part)?.socketId);
              selectSocket(socket);
            }}
            pickAreas={error ? [] : pickAreas}
            onSelectInstance={(instanceId, isAdding) => {
              if (isAdding) return toggleMarkedInstance(instanceId);
              markHintSeen('pick');
              focusInstance(instanceId);
            }}
            edgeBead={isEdgeBeadShown ? activeDomain.edgeBead : undefined}
            bead={shownDesign.bead}
            onUserMoveView={() => markHintSeen('view')}
          />
          {viewportHint ? (
            <p className="viewport-hint" data-covers-view="bottom">
              {VIEWPORT_HINT_TEXTS[viewportHint]}
            </p>
          ) : null}
          {mode === 'build' ? <ChristmasGreeting /> : null}
          <QuickActions target={selectionTarget} marked={markedTargets} />
          {/* 3D-vyn står kvar under sidorna, så att översiktsbilden till PDF:en går att ta. */}
          {drawing ? <DrawingPreview pages={drawing.pages} /> : null}
          <div className="view-actions" data-covers-view="top">
            <HouseNotice />
            <ViolationSummary
              violations={error ? [] : evaluation.violations}
              root={design.root}
              onShow={(instanceId) => (instanceId === design.root.id ? undefined : focusInstance(instanceId))}
            />
            <HistoryButtons />
            <button type="button" className="view-button" onClick={() => fitRef.current?.()} title={uiStrings.fitView}>
              <Focus aria-hidden="true" size={20} />
              <span className="view-button-label">{uiStrings.fitView}</span>
            </button>
          </div>
        </section>
        <SettingsPanel
          evaluation={evaluation}
          error={error}
          captureOverview={captureRef}
          isDrawingMode={mode === 'drawing'}
          drawing={drawing}
          onShowBuild={() => void chooseMode('build')}
        />
      </main>
      <ViewportProbe />
    </div>
  );
}
