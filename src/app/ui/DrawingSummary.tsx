import { useId } from 'react';
import { PAPER_FORMATS } from '../../core/layout/paper';
import type { PaperFormat } from '../../core/layout/paper';
import { useShallow } from 'zustand/react/shallow';
import { useDesignStore } from '../state/designStore';
import { useViewSettings } from '../state/viewSettings';
import { activeDomain, translate } from '../activeDomain';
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
 * underst pappersformatet (ägarens val) och om materialets recept ska med.
 * Ingen rubrik eller hjälptext för sidorna (ägarens val).
 */
export function DrawingSummary({ pageCount, partCount, steps, hasErrors, onShowBuild }: DrawingSummaryProps) {
  const { paper, setPaper } = useDesignStore(useShallow(({ paper, setPaper }) => ({ paper, setPaper })));
  const { isRecipeIncluded, setRecipeIncluded } = useViewSettings();
  const paperId = useId();
  const recipeId = useId();
  const hasRecipe = activeDomain.materials.some((material) => material.recipe);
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
      {hasRecipe ? (
        <div className="field">
          <label className="field-checkbox" htmlFor={recipeId}>
            <input
              id={recipeId}
              type="checkbox"
              checked={isRecipeIncluded}
              aria-describedby={`${recipeId}-hint`}
              onChange={(event) => setRecipeIncluded(event.target.checked)}
            />
            <span>{translate('recipe.include')}</span>
          </label>
          <p className="field-message field-hint" id={`${recipeId}-hint`}>
            {translate('hint.includeRecipe')}
          </p>
        </div>
      ) : null}
    </section>
  );
}
