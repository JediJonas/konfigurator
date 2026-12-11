import { useEffect, useMemo, useRef, useState } from 'react';
import type { Design } from '../../core/model/design';
import type { EdgeBead } from '../../core/model/domain';
import type { Part } from '../../core/model/part';
import type { DesignEvaluation } from '../../core/rules/evaluateDesign';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { placeInstances } from '../../core/pipeline/placeInstances';
import type { BeadGeometryData } from '../three/edgeBeadGeometry';
import { activeDomain, translate } from '../activeDomain';
import type { DesignViewRequest, DesignViewResult } from './designView';
import { computeDesignView } from './designView';

/** Det App visar för designen: delar och regler, med kristyren när den visas. */
export interface ShownDesign {
  evaluation: DesignEvaluation;
  /** Varför designen inte går att räkna; delarna är då de senaste som gick. */
  error?: string;
  /** Delarna som 3D-vyn visar, de senaste som gick att räkna. */
  shownParts: Part[];
  bead?: BeadGeometryData;
}

type ResultListener = (result: DesignViewResult) => void;

let worker: Worker | undefined;
const listeners = new Set<ResultListener>();
let nextRequestId = 1;

function createWorker(): Worker {
  const created = new Worker(new URL('./designViewWorker.ts', import.meta.url), { type: 'module' });
  created.onmessage = (event: MessageEvent<DesignViewResult>) => notify(event.data);
  return created;
}

function notify(result: DesignViewResult) {
  listeners.forEach((listener) => listener(result));
}

function sendRequest(request: DesignViewRequest): void {
  if (typeof Worker === 'undefined') {
    // Utan worker, t.ex. i en äldre webbläsare, räknas allt direkt.
    queueMicrotask(() => notify(computeDesignView(request, activeDomain, translate)));
    return;
  }
  worker ??= createWorker();
  worker.postMessage(request);
}

function computeNow(design: Design, edgeBead: EdgeBead | undefined): DesignViewResult {
  return computeDesignView({ id: 0, design, edgeBead }, activeDomain, translate);
}

/** Placeringen räknas där den används, eftersom den bär objekttypernas funktioner och inte kan skickas till workern. */
function placeOrFail(design: Design): { placed: PlacedInstance[]; error?: string } {
  try {
    return { placed: placeInstances(design, activeDomain) };
  } catch (error) {
    return { placed: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Delarna, reglerna och kristyren för designen, räknade i en worker så att
 * fälten och 3D-vyn svarar direkt. Medan en ny design räknas gäller de senast
 * kända delarna och reglerna. När ett annat hus öppnas (`houseCount` ändras),
 * och första gången, räknas delarna direkt, så att kameran ställs in på rätt hus.
 */
export function useDesignView(design: Design, edgeBead: EdgeBead | undefined, houseCount: number): ShownDesign {
  const [shown, setShown] = useState(() => ({ houseCount, result: computeNow(design, undefined) }));
  if (shown.houseCount !== houseCount) setShown({ houseCount, result: computeNow(design, undefined) });
  const [lastGood, setLastGood] = useState<{ parts: Part[]; bead?: BeadGeometryData }>(() => ({ parts: shown.result.parts }));
  const requestIdRef = useRef(0);

  useEffect(() => {
    const listener: ResultListener = (result) => {
      if (result.requestId === requestIdRef.current) setShown((current) => ({ ...current, result }));
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    const request: DesignViewRequest = { id: nextRequestId++, design, edgeBead };
    requestIdRef.current = request.id;
    sendRequest(request);
  }, [design, edgeBead]);

  const placement = useMemo(() => placeOrFail(design), [design]);
  const { result } = shown;
  const error = placement.error ?? result.error;
  if (!result.error && result.parts !== lastGood.parts) setLastGood({ parts: result.parts, bead: result.bead });
  const evaluation = useMemo<DesignEvaluation>(
    () => (error ? { placed: [], parts: [], violations: [] } : { placed: placement.placed, parts: result.parts, violations: result.violations }),
    [error, placement.placed, result],
  );
  return { evaluation, error, shownParts: error ? lastGood.parts : result.parts, bead: edgeBead ? (error ? lastGood.bead : result.bead) : undefined };
}
