import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { RefObject } from 'react';
import { Box3, PerspectiveCamera, Sphere, Vector3 } from 'three';
import type { Group, Object3D, Scene, WebGLRenderer } from 'three';
import { croppedVerticalFovDegrees, overviewCameraPose } from './overviewCamera';
import { lightPositionForView } from './viewerLight';
import { requestShadowUpdate } from './shadowUpdates';

export interface OverviewImage {
  dataUrl: string;
  aspectRatio: number;
}

export type CaptureOverview = () => OverviewImage | undefined;

/** Bildformatet på ritningens första sida. */
export const OVERVIEW_ASPECT_RATIO = 4 / 3;
export const VIEWER_LIGHT_NAME = 'viewer-light';

interface OverviewCaptureProps {
  partsRef: RefObject<Group | null>;
  captureRef: RefObject<CaptureOverview | null>;
}

/**
 * Märker fatet, som inte är med på översiktsbilden. Golvet inne i huset och
 * skuggan på bordet är med (ägarens önskan), så att huset ser ut som i 3D-vyn.
 */
export const VIEWER_PLATE_FLAG = 'isViewerPlate';

/**
 * Tar översiktsbilden till PDF:en från samma vinkel som 3D-vyn under Bygg
 * (ägarens önskan), men med huset så stort det går. Bilden har ingen
 * bakgrund och inget fat men har skuggorna, och är beskuren tätt runt huset, så att den kan
 * fylla ritningens första sida. Ritar en bild med en egen kamera, kopierar
 * den och låter sedan vyn rita om sig som vanligt.
 */
export function OverviewCapture({ partsRef, captureRef }: OverviewCaptureProps) {
  const { gl, scene, camera, invalidate } = useThree();

  useEffect(() => {
    captureRef.current = () => {
      const parts = partsRef.current;
      if (!parts || !(camera instanceof PerspectiveCamera)) return undefined;
      const canvas = gl.domElement;
      const crop = centeredCrop(canvas.width, canvas.height);
      const sphere = new Box3().setFromObject(parts).getBoundingSphere(new Sphere());
      const overviewCamera = camera.clone();
      overviewCamera.aspect = OVERVIEW_ASPECT_RATIO;
      overviewCamera.fov = croppedVerticalFovDegrees(camera.fov, crop.height / canvas.height);
      const direction = camera.getWorldDirection(new Vector3()).negate();
      const pose = overviewCameraPose({
        center: sphere.center,
        radius: sphere.radius,
        verticalFovDegrees: overviewCamera.fov,
        aspectRatio: OVERVIEW_ASPECT_RATIO,
        direction,
      });
      overviewCamera.position.set(pose.position.x, pose.position.y, pose.position.z);
      overviewCamera.lookAt(sphere.center);
      // Kameran ritar hela duken men bara den beskurna mitten används.
      overviewCamera.aspect = canvas.width / canvas.height;
      overviewCamera.fov = camera.fov;
      overviewCamera.updateProjectionMatrix();
      pointLightAt(scene.getObjectByName(VIEWER_LIGHT_NAME), pose.position, sphere.center);
      const restore = hideBackground(scene, gl);
      // Lampan står någon annanstans än i vyn, så skuggan räknas om för bilden.
      requestShadowUpdate(gl);
      gl.render(scene, overviewCamera);
      restore();
      const image = copyRegion(canvas, crop);
      invalidate();
      return image;
    };
    return () => {
      captureRef.current = null;
    };
  }, [camera, captureRef, gl, invalidate, partsRef, scene]);

  return null;
}

/** Tar bort bakgrunden och döljer fatet medan bilden ritas. Ger en funktion som ställer tillbaka dem. */
function hideBackground(scene: Scene, gl: WebGLRenderer): () => void {
  const background = scene.background;
  const clearAlpha = gl.getClearAlpha();
  const hidden: Object3D[] = [];
  scene.traverse((object) => {
    if (object.userData[VIEWER_PLATE_FLAG] && object.visible) hidden.push(object);
  });
  for (const object of hidden) object.visible = false;
  scene.background = null;
  gl.setClearAlpha(0);
  return () => {
    for (const object of hidden) object.visible = true;
    scene.background = background;
    gl.setClearAlpha(clearAlpha);
  };
}

function pointLightAt(light: Object3D | undefined, viewer: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }): void {
  if (!light) return;
  const position = lightPositionForView(viewer, target);
  light.position.set(position.x, position.y, position.z);
  light.updateMatrixWorld();
}

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

function centeredCrop(width: number, height: number): Region {
  if (width / height > OVERVIEW_ASPECT_RATIO) {
    const cropWidth = height * OVERVIEW_ASPECT_RATIO;
    return { x: (width - cropWidth) / 2, y: 0, width: cropWidth, height };
  }
  const cropHeight = width / OVERVIEW_ASPECT_RATIO;
  return { x: 0, y: (height - cropHeight) / 2, width, height: cropHeight };
}

/** Kopierar området och beskär det tätt runt det som syns, så att bilden kan fylla sidan. */
function copyRegion(source: HTMLCanvasElement, region: Region): OverviewImage | undefined {
  const full = document.createElement('canvas');
  full.width = Math.round(region.width);
  full.height = Math.round(region.height);
  const fullContext = full.getContext('2d');
  if (!fullContext) return undefined;
  fullContext.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, full.width, full.height);
  const visible = findVisibleBox(fullContext.getImageData(0, 0, full.width, full.height));
  if (!visible) return { dataUrl: full.toDataURL('image/png'), aspectRatio: full.width / full.height };
  const target = document.createElement('canvas');
  target.width = visible.width;
  target.height = visible.height;
  target.getContext('2d')?.drawImage(full, visible.x, visible.y, visible.width, visible.height, 0, 0, visible.width, visible.height);
  return { dataUrl: target.toDataURL('image/png'), aspectRatio: visible.width / visible.height };
}

/** Rutan runt bildpunkterna som inte är genomskinliga, eller ingenting om bilden är tom. */
function findVisibleBox(image: ImageData): Region | undefined {
  let minX = image.width;
  let minY = image.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3] === 0) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) return undefined;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
