import { useId, useState } from 'react';
import type { Instance } from '../../core/model/design';
import type { RuleViolation } from '../../core/rules/rule';
import { nameInstance } from './instanceNames';
import { uiStrings } from './strings.sv';

interface ViolationSummaryProps {
  violations: readonly RuleViolation[];
  root: Instance;
  /** Öppnar objektet felet gäller i panelen och markerar det i 3D-vyn. */
  onShow: (instanceId: string) => void;
}

/**
 * Felen och varningarna i en ruta ovanpå 3D-vyn, i stället för i panelen, så
 * att inga fält flyttar sig när ett fel kommer eller går (ägarens önskan).
 * Rutan visar antalet och det första felet; utfälld visar den alla, och ett
 * tryck på ett fel öppnar objektet det gäller.
 */
export function ViolationSummary({ violations, root, onShow }: ViolationSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const listId = useId();
  const sorted = [...violations].sort((a, b) => levelOrder(a) - levelOrder(b));
  const first = sorted[0];
  if (!first) return null;
  const errorCount = violations.filter((violation) => violation.level === 'error').length;
  const count = errorCount > 0 ? uiStrings.errorCount(errorCount) : uiStrings.warningCount(violations.length);
  const describe = (violation: RuleViolation) => `${nameOf(root, violation.instanceId)}: ${violation.message}`;
  return (
    <div className={`violation-summary${errorCount > 0 ? '' : ' violation-summary-warning'}`} role="alert">
      <button type="button" className="violation-summary-toggle" aria-expanded={isExpanded} aria-controls={listId} onClick={() => setIsExpanded(!isExpanded)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 7v6M12 16.5v.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="violation-summary-count">{count}</span>
        <span className="violation-summary-first">{describe(first)}</span>
      </button>
      {isExpanded ? (
        <ul className="violation-summary-list" id={listId}>
          {sorted.map((violation) => (
            <li key={`${violation.instanceId}/${violation.message}`}>
              <button type="button" className="violation-summary-item" onClick={() => onShow(violation.instanceId)}>
                <strong>{violation.level === 'error' ? uiStrings.cannotBuild : uiStrings.warning}</strong> {describe(violation)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Fel före varningar. */
function levelOrder(violation: RuleViolation): number {
  return violation.level === 'error' ? 0 : 1;
}

/** Objektets namn, t.ex. "Fönster 1", eller "Huset" för det som gäller hela huset. */
function nameOf(root: Instance, instanceId: string): string {
  return instanceId === root.id ? uiStrings.house : nameInstance(root, instanceId);
}
