import { useEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';

/** Pekaren över något i 3D-vyn som går att trycka på, som över en länk (ägarens önskan). */
const CLICKABLE_CURSOR = 'pointer';

interface ClickableCursorHandlers {
  onPointerOver: (event: ThreeEvent<PointerEvent>) => void;
  onPointerOut: () => void;
}

/**
 * Visar en hand när pekaren är över en del eller en yta att trycka på, t.ex. ett fönsterhål.
 * React Three Fiber skickar "ut" för den förra ytan före "in" för nästa, så handen står kvar mellan två delar.
 */
export function useClickableCursor(): ClickableCursorHandlers {
  const canvas = useThree((state) => state.gl.domElement);
  const isHoveredRef = useRef(false);
  // Tas ytan bort medan pekaren är över den kommer inget "ut", så pekaren återställs här.
  useEffect(
    () => () => {
      if (isHoveredRef.current) showCursor(canvas, '');
    },
    [canvas],
  );
  return useMemo(
    () => ({
      onPointerOver(event: ThreeEvent<PointerEvent>) {
        // Bara den närmaste ytan under pekaren räknas, inte de bakom.
        event.stopPropagation();
        isHoveredRef.current = true;
        showCursor(canvas, CLICKABLE_CURSOR);
      },
      onPointerOut() {
        isHoveredRef.current = false;
        showCursor(canvas, '');
      },
    }),
    [canvas],
  );
}

/** Tom text ger webbläsarens vanliga pekare igen. */
function showCursor(canvas: HTMLElement, cursor: string): void {
  canvas.style.cursor = cursor;
}
