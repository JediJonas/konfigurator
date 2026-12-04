import { uiStrings } from './strings.sv';

export type AppMode = 'build' | 'drawing';

const MODES: { mode: AppMode; label: string }[] = [
  { mode: 'build', label: uiStrings.buildMode },
  { mode: 'drawing', label: uiStrings.drawingMode },
];

/** Bygg och Ritning högst upp (ägarens val): man bygger huset och ser sedan sidorna som skrivs ut. */
export function ModeTabs({ mode, onChoose }: { mode: AppMode; onChoose: (mode: AppMode) => void }) {
  return (
    <div className="mode-tabs" role="tablist" aria-label={uiStrings.modeLabel}>
      {MODES.map((candidate) => (
        <button
          key={candidate.mode}
          type="button"
          role="tab"
          className="mode-tab"
          aria-selected={candidate.mode === mode}
          onClick={() => onChoose(candidate.mode)}
        >
          {candidate.label}
        </button>
      ))}
    </div>
  );
}
