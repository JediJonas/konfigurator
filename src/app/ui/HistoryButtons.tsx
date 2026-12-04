import { useEffect } from 'react';
import { useDesignStore } from '../state/designStore';
import { isTextEntry, readHistoryShortcut } from './historyShortcut';
import { uiStrings } from './strings.sv';
import { Redo2, Undo2 } from 'lucide-react';

/** Ångra och Gör om med kortkommandon på dator, utom i ett textfält där webbläsaren ångrar det man skriver. */
function useHistoryShortcuts() {
  const undo = useDesignStore((state) => state.undo);
  const redo = useDesignStore((state) => state.redo);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = readHistoryShortcut(event);
      if (!action || isTextEntry(event.target)) return;
      event.preventDefault();
      if (action === 'undo') undo();
      else redo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);
}

/** Ångra och Gör om i 3D-vyns hörn bredvid Centrera (ägarens val), och samma sak med kortkommandon på dator. */
export function HistoryButtons() {
  useHistoryShortcuts();
  return (
    <>
      <UndoButton />
      <RedoButton />
    </>
  );
}

function UndoButton() {
  const canUndo = useDesignStore((state) => state.history.past.length > 0);
  const undo = useDesignStore((state) => state.undo);
  return (
    <button type="button" className="view-button" onClick={undo} disabled={!canUndo} title={uiStrings.undoHint}>
      <Undo2 aria-hidden="true" size={20} />
      <span className="view-button-label">{uiStrings.undo}</span>
    </button>
  );
}

function RedoButton() {
  const canRedo = useDesignStore((state) => state.history.future.length > 0);
  const redo = useDesignStore((state) => state.redo);
  return (
    <button type="button" className="view-button" onClick={redo} disabled={!canRedo} title={uiStrings.redoHint}>
      <Redo2 aria-hidden="true" size={20} />
      <span className="view-button-label">{uiStrings.redo}</span>
    </button>
  );
}
