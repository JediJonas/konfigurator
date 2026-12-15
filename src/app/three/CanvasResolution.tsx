import { useStore, useThree } from '@react-three/fiber';
import type { RootState } from '@react-three/fiber';
import { useEffect } from 'react';
import { hasCanvasBufferChanged, movingPixelRatio } from './movingResolution';
import type { CanvasBuffer } from './movingResolution';

/**
 * Ritar 3D-vyn direkt, i samma uppgift som dukens bildbuffert ändrades.
 * När duken byter storlek eller upplösning töms den, och med `frameloop="demand"`
 * ritas den annars först vid nästa bild. Safari hinner då visa den tomma duken,
 * vilket syns som flimmer, t.ex. när arket fälls upp i mobilen.
 */
function redrawNow(state: RootState): void {
  if (!state.internal.active) return;
  state.advance(performance.now(), true);
}

/**
 * Ritar om direkt när React Three Fiber har gett duken ny storlek eller
 * upplösning, t.ex. när arket med inställningarna fälls upp eller ner, eller
 * när Safaris verktygsfält ändrar sidans höjd.
 */
export function RedrawOnResize() {
  const store = useStore();

  useEffect(
    () =>
      // React Three Fibers egen prenumeration, som ger duken den nya storleken, kom före den här.
      store.subscribe((next, previous) => {
        if (hasCanvasBufferChanged(measureCanvasBuffer(previous), measureCanvasBuffer(next))) redrawNow(next);
      }),
    [store],
  );
  return null;
}

function measureCanvasBuffer(state: RootState): CanvasBuffer {
  return { width: state.size.width, height: state.size.height, pixelRatio: state.viewport.dpr };
}

/**
 * Ritar med färre bildpunkter (`movingPixelRatio`) per CSS-pixel medan man vrider
 * eller zoomar och skarpt igen när vyn har stått still en stund
 * (`performance.debounce` på duken). Bara rörelser som man gör själv sänker
 * upplösningen, inte kontrollernas inbromsning efteråt eller Centreras glidning:
 * inbromsningen flyttar kameran en aning varje gång vyn ritas, så att ritningen
 * med skarp upplösning sänkte den igen, och vyn växlade mellan suddig och skarp
 * om och om igen (flimmer i mobilen). Ställer duken direkt i stället för via
 * `setDpr`, eftersom React Three Fiber sätter tillbaka skärmens upplösning
 * varje gång duken ritas om av React, och ritar om direkt efter bytet, så att
 * duken aldrig visas tom (`redrawNow`).
 */
export function MovingResolution() {
  const gl = useThree((state) => state.gl);
  const get = useThree((state) => state.get);
  const controls = useThree((state) => state.controls) as unknown as ControlsEvents | null;
  const isMoving = useThree((state) => state.performance.current < state.performance.max);
  const sharpRatio = useThree((state) => state.viewport.dpr);

  useEffect(() => {
    if (!controls) return;
    // Sant mellan att man tar tag i vyn och släpper, även för ett steg med scrollhjulet.
    let isUserHolding = false;
    const hold = () => {
      isUserHolding = true;
    };
    const release = () => {
      isUserHolding = false;
    };
    const lowerWhileHeld = () => {
      if (isUserHolding) get().performance.regress();
    };
    controls.addEventListener('start', hold);
    controls.addEventListener('change', lowerWhileHeld);
    controls.addEventListener('end', release);
    return () => {
      controls.removeEventListener('start', hold);
      controls.removeEventListener('change', lowerWhileHeld);
      controls.removeEventListener('end', release);
    };
  }, [controls, get]);

  useEffect(() => {
    const ratio = isMoving ? movingPixelRatio(sharpRatio) : sharpRatio;
    if (gl.getPixelRatio() === ratio) return;
    gl.setPixelRatio(ratio);
    redrawNow(get());
  }, [gl, get, isMoving, sharpRatio]);
  return null;
}

interface ControlsEvents {
  addEventListener: (type: 'start' | 'change' | 'end', listener: () => void) => void;
  removeEventListener: (type: 'start' | 'change' | 'end', listener: () => void) => void;
}
