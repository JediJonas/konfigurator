import { useEffect, useMemo, useRef, useState } from 'react';
import { buildDrawingPages } from '../../core/export/drawingDocument';
import { PAPER_FORMATS } from '../../core/layout/paper';
import { createDrawingRequest } from '../export/drawingRequest';
import type { OverviewImage } from '../three/OverviewCapture';
import type { Part } from '../../core/model/part';
import type { DesignEvaluation } from '../../core/rules/evaluateDesign';
import { evaluateDesign } from '../../core/rules/evaluateDesign';
import { activeDomain, translate } from '../activeDomain';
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
import { describeSelectionTarget } from './selectionTarget';
import { chooseViewportHint } from './viewportHint';
import { uiStrings } from './strings.sv';
import { Focus } from 'lucide-react';

const VIEWPORT_HINT_TEXTS: Record<HintId, string> = {
  view: uiStrings.viewHint,
  pick: uiStrings.pickHint,
  arrowMove: uiStrings.arrowMoveHint,
  arrowResize: uiStrings.arrowResizeHint,
};

/** Sant med mus eller styrplatta, där det oftast finns ett tangentbord; på pekskärm visas inga tips om piltangenterna. */
function hasKeyboard(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

const EMPTY_EVALUATION: DesignEvaluation = { placed: [], parts: [], violations: [] };

type EvaluationResult = { evaluation: DesignEvaluation; error?: string };

export function App() {
  const design = useDesignStore((state) => state.design);
  const viewRequest = useDesignStore((state) => state.viewRequest);
  const selectedSocket = useDesignStore((state) => state.selectedSocket);
  const selectSocket = useDesignStore((state) => state.selectSocket);
  const focusInstance = useDesignStore((state) => state.focusInstance);
  const focusedInstance = useDesignStore((state) => state.focusedInstance);
  const openInstanceId = useDesignStore((state) => state.openInstanceId);
  const isOpenInstanceHighlighted = useDesignStore((state) => state.isOpenInstanceHighlighted);
  const selectedGroupSocket = useDesignStore((state) => state.selectedGroupSocket);
  const seenHints = useSeenHints((state) => state.seen);
  const markHintSeen = useSeenHints((state) => state.markHintSeen);
  const isEdgeBeadShown = useViewSettings((state) => state.isEdgeBeadShown);
  const captureRef = useRef<CaptureOverview>(null);
  const fitRef = useRef<FitView>(null);
  const [lastGoodParts, setLastGoodParts] = useState<Part[]>([]);
  const result = useMemo<EvaluationResult>(() => {
    try {
      return { evaluation: evaluateDesign(design, activeDomain, translate) };
    } catch (error) {
      return { evaluation: EMPTY_EVALUATION, error: error instanceof Error ? error.message : String(error) };
    }
  }, [design]);
  const { evaluation } = result;
  // Vid ett ogiltigt värde visas senaste giltiga huset i stället för ett tomt fat.
  if (!result.error && evaluation.parts !== lastGoodParts) setLastGoodParts(evaluation.parts);
  const pickAreas = useMemo(() => listPickAreas(evaluation.placed), [evaluation.placed]);
  const material = activeDomain.materials.find((candidate) => candidate.id === design.material.id);
  const highlight = useMemo(
    () => describeHighlight(evaluation.placed, evaluation.parts, { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket }),
    [evaluation, selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket],
  );

  const paper = useDesignStore((state) => state.paper);
  const houseName = useDesignStore((state) => state.houseName);
  const [mode, setMode] = useState<AppMode>('build');
  const [overviewImage, setOverviewImage] = useState<OverviewImage>();
  // Sidorna räknas bara när fliken Ritning är vald, med samma underlag som PDF:en.
  const drawing = useMemo(() => {
    if (mode !== 'drawing' || result.error) return undefined;
    const request = createDrawingRequest({ design, parts: evaluation.parts, placed: evaluation.placed, paper: PAPER_FORMATS[paper], overviewImage, houseName });
    return { pages: buildDrawingPages(request), ...summarizeDrawing(request) };
  }, [mode, result.error, design, evaluation.parts, evaluation.placed, paper, overviewImage, houseName]);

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
    if (mode !== 'drawing' || result.error || evaluation.parts === overviewPartsRef.current) return;
    let isCurrent = true;
    void captureOverview().then((image) => {
      if (isCurrent) setOverviewImage(image);
    });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- captureOverview läser bara samma tillstånd.
  }, [mode, result.error, evaluation.parts]);

  const selectionTarget = useMemo(
    () => (result.error ? undefined : describeSelectionTarget(evaluation.placed, { selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket })),
    [result.error, evaluation.placed, selectedSocket, focusedInstance, openInstanceId, isOpenInstanceHighlighted, selectedGroupSocket],
  );
  // Under Ritning ligger sidorna över 3D-vyn, och då flyttar pilarna inget.
  useArrowKeySteps(mode === 'build' ? selectionTarget : undefined);
  const viewportHint = mode === 'build' ? chooseViewportHint(seenHints, selectionTarget, hasKeyboard()) : undefined;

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
            parts={result.error ? lastGoodParts : evaluation.parts}
            color={material?.color ?? '#a8652f'}
            captureRef={captureRef}
            fitRef={fitRef}
            viewRequest={viewRequest}
            highlight={highlight}
            onSelectPart={(partId) => {
              if (partId) markHintSeen('pick');
              // En fönsterlucka eller ett dörrblad öppnar sitt fönster eller sin dörr.
              const leafId = partId ? findLeafInstanceOf(evaluation.placed, evaluation.parts, partId) : undefined;
              if (leafId) return focusInstance(leafId);
              const part = evaluation.parts.find((candidate) => candidate.id === partId);
              const socket = findSocketOwnedBy(evaluation.placed, partId);
              // Taket öppnar takets fält på sektionen det hör till och väljer takfallet man tryckte på; en vägg väljs och öppnas i panelen.
              if (!socket && part?.paramGroupKey) return focusInstance(part.sourceInstanceId, part.paramGroupKey, findGroupSocketOwning(evaluation.placed, part)?.socketId);
              selectSocket(socket);
            }}
            pickAreas={result.error ? [] : pickAreas}
            onSelectInstance={(instanceId) => {
              markHintSeen('pick');
              focusInstance(instanceId);
            }}
            edgeBead={isEdgeBeadShown ? activeDomain.edgeBead : undefined}
            onUserMoveView={() => markHintSeen('view')}
          />
          {viewportHint ? (
            <p className="viewport-hint" data-covers-view="bottom">
              {VIEWPORT_HINT_TEXTS[viewportHint]}
            </p>
          ) : null}
          {mode === 'build' ? <ChristmasGreeting /> : null}
          <QuickActions target={selectionTarget} />
          {/* 3D-vyn står kvar under sidorna, så att översiktsbilden till PDF:en går att ta. */}
          {drawing ? <DrawingPreview pages={drawing.pages} /> : null}
          <div className="view-actions" data-covers-view="top">
            <HouseNotice />
            <ViolationSummary violations={result.error ? [] : evaluation.violations} root={design.root} onShow={(instanceId) => (instanceId === design.root.id ? undefined : focusInstance(instanceId))} />
            <HistoryButtons />
            <button type="button" className="view-button" onClick={() => fitRef.current?.()} title={uiStrings.fitView}>
              <Focus aria-hidden="true" size={20} />
            <span className="view-button-label">{uiStrings.fitView}</span>
            </button>
          </div>
        </section>
        <SettingsPanel evaluation={evaluation} error={result.error} captureOverview={captureRef} isDrawingMode={mode === 'drawing'} drawing={drawing} onShowBuild={() => void chooseMode('build')} />
      </main>
      <ViewportProbe />
    </div>
  );
}
