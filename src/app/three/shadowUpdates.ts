import type { WebGLRenderer } from 'three';

/**
 * Skuggan ritas om bara när någon ber om det, i stället för vid varje bild.
 * Ger en funktion som slår på det vanliga igen.
 */
export function updateShadowsOnRequest(renderer: WebGLRenderer): () => void {
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  return () => {
    renderer.shadowMap.autoUpdate = true;
  };
}

/** Skuggan ritas om vid nästa bild, t.ex. när lampan har flyttat sig eller huset har ändrats. */
export function requestShadowUpdate(renderer: WebGLRenderer): void {
  renderer.shadowMap.needsUpdate = true;
}
