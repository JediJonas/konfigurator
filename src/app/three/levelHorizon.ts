import type { Camera, Vector3 } from 'three';

/** Uppåt i 3D-vyn: fatet ligger i xz-planet och y pekar upp. */
export const WORLD_UP: readonly [number, number, number] = [0, 1, 0];
/** Så här mycket får kamerans upp-riktning avvika innan den rättas; avrundningsfel räknas inte. */
const UP_TOLERANCE = 1e-6;

/**
 * Rättar kameran så att horisonten är vågrät, om den har börjat luta. Ramen
 * som glider kameran vid Centrera sätter kamerans upp-riktning till kamerans
 * egen under glidningen. Avbryts glidningen av att man scrollar eller drar
 * blir den kvar, och kontrollerna vrider sedan runt den lutande riktningen så
 * att huset lutar. Ger sant när kameran rättades.
 */
export function levelCameraHorizon(camera: Camera, target: Vector3): boolean {
  const [x, y, z] = WORLD_UP;
  const isLevel = Math.abs(camera.up.x - x) < UP_TOLERANCE && Math.abs(camera.up.y - y) < UP_TOLERANCE && Math.abs(camera.up.z - z) < UP_TOLERANCE;
  if (isLevel) return false;
  camera.up.set(x, y, z);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return true;
}

