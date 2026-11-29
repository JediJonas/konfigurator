import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import type { Camera } from 'three';
import { levelCameraHorizon } from '../../src/app/three/levelHorizon';

/** Hur mycket horisonten lutar i bild, i grader: kamerans högerriktning ska vara vågrät. */
function measureTiltDegrees(camera: Camera): number {
  camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  return (Math.asin(right.y) * 180) / Math.PI;
}

/** En kamera snett ovanför huset, som efter Centrera. */
function placeCamera(up: Vector3): { camera: PerspectiveCamera; target: Vector3 } {
  const camera = new PerspectiveCamera(40, 1.4, 1, 5000);
  const target = new Vector3(0, 70, 0);
  camera.position.set(300, 250, 400);
  camera.up.copy(up);
  camera.lookAt(target);
  return { camera, target };
}

describe('horisonten är vågrät', () => {
  it('rättar en kamera vars upp-riktning blev kvar från en avbruten glidning', () => {
    // Glidningen sätter upp-riktningen till kamerans egen, lutad mot kameran och lite åt sidan.
    const { camera, target } = placeCamera(new Vector3(0.2, 1, -0.1).normalize());
    expect(Math.abs(measureTiltDegrees(camera))).toBeGreaterThan(5);
    expect(levelCameraHorizon(camera, target)).toBe(true);
    expect(measureTiltDegrees(camera)).toBeCloseTo(0, 6);
    expect(camera.up.toArray()).toEqual([0, 1, 0]);
  });

  it('låter en vågrät kamera vara', () => {
    const { camera, target } = placeCamera(new Vector3(0, 1, 0));
    const before = camera.quaternion.clone();
    expect(levelCameraHorizon(camera, target)).toBe(false);
    expect(camera.quaternion.equals(before)).toBe(true);
  });
});
