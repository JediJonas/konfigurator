import type { RuleViolation } from '../../core/rules/rule';

/**
 * Märket på en rubrik när något under den inte går att bygga. Felen själva
 * står ovanpå 3D-vyn (`ViolationSummary`), så att panelen inte ändrar höjd
 * när ett fel kommer eller går (ägarens önskan).
 */
export function ErrorBadge() {
  return (
    <span className="error-badge" aria-hidden="true">
      !
    </span>
  );
}

/** Om något bland felen stoppar ritningen; varningar ger inget märke. */
export function hasError(violations: readonly RuleViolation[]): boolean {
  return violations.some((violation) => violation.level === 'error');
}
