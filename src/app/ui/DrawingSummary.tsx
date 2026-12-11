import { useId } from 'react';
import { PAPER_FORMATS } from '../../core/layout/paper';
import type { PaperFormat } from '../../core/layout/paper';
import { useShallow } from 'zustand/react/shallow';
import { useDesignStore } from '../state/designStore';
import type { BuildStepSummary } from './drawingSummary';
import { uiStrings } from './strings.sv';

interface DrawingSummaryProps {
  pageCount: number;
  partCount: number;
  steps: BuildStepSummary[];
  hasErrors: boolean;
  onShowBuild: () => void;
}

/**
 * Panelen när fliken Ritning är vald: antal sidor och delar, byggordning och
 * underst pappersformatet (ägarens val). Ingen rubrik eller hjälptext för
 * sidorna (ägarens val).
 */
export function DrawingSummary({ pageCount, partCount, steps, hasErrors, onShowBuild }: DrawingSummaryProps) {
  const { paper, setPaper } = useDesignStore(useShallow(({ paper, setPaper }) => ({ paper, setPaper })));
  const paperId = useId();
  return (
    <section className="drawing-summary" aria-label={uiStrings.drawingMode}>
      <p className="drawing-summary-counts">{uiStrings.drawingCounts(pageCount, partCount)}</p>
      <h2>{uiStrings.buildOrder}</h2>
      <ol className="build-steps">
        {steps.map((step) => (
          <li key={step.label}>
            {step.label} <span className="field-hint">{uiStrings.partNumbers(step.partNumbers)}</span>
          </li>
        ))}
      </ol>
      {hasErrors ? (
        <button type="button" className="secondary-button" onClick={onShowBuild}>
          {uiStrings.backToBuild}
        </button>
      ) : null}
      <div className="field">
        <label htmlFor={paperId}>{uiStrings.paper}</label>
        <select id={paperId} value={paper} onChange={(event) => setPaper(event.target.value as PaperFormat['id'])}>
          {Object.values(PAPER_FORMATS).map((format) => (
            <option key={format.id} value={format.id}>
              {format.id}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
