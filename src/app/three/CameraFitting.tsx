import { useFrame, useThree } from '@react-three/fiber';
import { useBounds } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { PerspectiveCamera, Vector3 } from 'three';
import type { Part } from '../../core/model/part';
import { COVERS_VIEW_ATTRIBUTE, fitCameraToParts } from './cameraFit';
import { WORLD_UP } from './levelHorizon';
import type { CameraView } from '../state/cameraView';
import { useCameraView } from '../state/cameraView';
import type { ViewRequest } from '../state/designStore';
import { START_CAMERA_POSITION_MM } from './startCamera';
import { createSettleWatcher } from './startViewSettle';

export type FitView = () => void;

interface CameraFittingProps {
  parts: Part[];
  fitRef: RefObject<FitView | null>;
  viewRequest: ViewRequest;
}

interface OrbitControlsLike {
  target: Vector3;
  update: () => void;
}

/**
 * Ställer kameran så att hela huset syns när det visas första gången och när
 * man trycker på knappen för att centrera. När ett annat hus öppnas visas det
 * med vinkeln som sparades med det, annars ställs kameran in på det. Ett hus
 * från en länk glider in till sin vinkel. Efter
 * Börja om ställs den in sett från samma håll som när appen startar. Annars
 * behåller kameran sitt läge när måtten ändras, så att vyn inte hoppar; ägaren
 * vill zooma själv. PDF:ens översiktsbild har en egen kamera.
 */
export function CameraFitting({ parts, fitRef, viewRequest }: CameraFittingProps) {
  const bounds = useBounds();
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as OrbitControlsLike | null;
  const invalidate = useThree((state) => state.invalidate);
  const canvas = useThree((state) => state.gl.domElement);
  const setViewReader = useCameraView((state) => state.setViewReader);
  const markStartViewShown = useCameraView((state) => state.markStartViewShown);
  // Väntar på att kameran står still efter första glidningen, så att julhälsningen kommer efter den.
  const settleWatcherRef = useRef<ReturnType<typeof createSettleWatcher> | undefined>(undefined);
  // Ett hus som öppnades innan vyn fanns, t.ex. från en länk, visas med sin vinkel första gången.
  const shownCountRef = useRef<number | undefined>(undefined);
  const partsRef = useRef(parts);
  useEffect(() => {
    partsRef.current = parts;
  }, [parts]);

  useEffect(() => {
    fitRef.current = () => fitToParts(bounds, partsRef.current, { camera: camera as PerspectiveCamera, canvas });
    return () => {
      fitRef.current = null;
    };
  }, [bounds, fitRef, camera, canvas]);

  useEffect(() => {
    if (!controls) return;
    setViewReader(() => ({ position: camera.position.toArray(), target: controls.target.toArray() }));
    return () => setViewReader(undefined);
  }, [camera, controls, setViewReader]);

  useEffect(() => {
    if (viewRequest.count === shownCountRef.current || parts.length === 0) return;
    // Den sparade vinkeln behöver kontrollerna, som kommer en bild efter kameran.
    if (viewRequest.view && !controls) return;
    const isFirstView = shownCountRef.current === undefined;
    shownCountRef.current = viewRequest.count;
    if (viewRequest.view && viewRequest.isGliding) {
      glideToView(bounds, viewRequest.view);
      if (isFirstView) settleWatcherRef.current = createSettleWatcher(performance.now());
    } else if (viewRequest.view && controls) {
      showView(viewRequest.view, camera.position, controls);
      invalidate();
      if (isFirstView) markStartViewShown();
    } else {
      fitToParts(bounds, parts, { camera: camera as PerspectiveCamera, canvas, fromPosition: viewRequest.isFromStart ? START_CAMERA_POSITION_MM : undefined });
      if (isFirstView) settleWatcherRef.current = createSettleWatcher(performance.now());
    }
  }, [bounds, parts, viewRequest, camera, controls, invalidate, canvas, markStartViewShown]);

  useFrame((state) => {
    const isSettled = settleWatcherRef.current;
    if (!isSettled) return;
    if (isSettled(camera.position.toArray(), performance.now())) {
      settleWatcherRef.current = undefined;
      markStartViewShown();
    } else {
      // Vyn ritar bara om vid ändringar, så en bild till behövs för att se att kameran stannat.
      state.invalidate();
    }
  });
  return null;
}

/**
 * Glider till läget där huset fyller bilden med en liten marginal
 * (`fitCameraToParts`). Ramen ställer bara in kamerans när- och fjärrgräns.
 * Upp-riktningen anges, så att glidningen slutar med vågrät horisont även
 * om kameran lutade när den började. Med `fromPosition` räknas läget sett
 * därifrån i stället för från kamerans håll, men glidningen börjar där kameran står.
 */
interface FitViewFrame {
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  fromPosition?: [number, number, number];
}

function fitToParts(bounds: ReturnType<typeof useBounds>, parts: Part[], { camera, canvas, fromPosition }: FitViewFrame): void {
  bounds.refresh().clip();
  const [x, y, z] = fromPosition ?? camera.position.toArray();
  const fitted = fitCameraToParts(parts, {
    position: { x, y, z },
    up: { x: camera.up.x, y: camera.up.y, z: camera.up.z },
    verticalFovDegrees: camera.fov,
    aspectRatio: camera.aspect,
    ...measureCoveredShares(canvas),
  });
  if (!fitted) {
    bounds.fit();
    return;
  }
  const { position, target } = fitted;
  bounds.moveTo([position.x, position.y, position.z]).lookAt({ target: [target.x, target.y, target.z], up: [...WORLD_UP] });
}

/**
 * Hur mycket av vyns höjd upptill och nertill som knapparna och tipset ovanpå
 * den täcker, så att Centrera inte ställer huset bakom dem.
 */
function measureCoveredShares(canvas: HTMLCanvasElement): { coveredTopShare: number; coveredBottomShare: number } {
  const view = canvas.getBoundingClientRect();
  const shares = { coveredTopShare: 0, coveredBottomShare: 0 };
  let viewport = canvas.parentElement;
  while (viewport && !viewport.querySelector(`[${COVERS_VIEW_ATTRIBUTE}]`)) viewport = viewport.parentElement;
  if (view.height <= 0 || !viewport) return shares;
  for (const element of viewport.querySelectorAll<HTMLElement>(`[${COVERS_VIEW_ATTRIBUTE}]`)) {
    const box = element.getBoundingClientRect();
    if (box.height <= 0) continue;
    if (element.getAttribute(COVERS_VIEW_ATTRIBUTE) === 'top') shares.coveredTopShare = Math.max(shares.coveredTopShare, (box.bottom - view.top) / view.height);
    else shares.coveredBottomShare = Math.max(shares.coveredBottomShare, (view.bottom - box.top) / view.height);
  }
  return shares;
}

/** Glider från där kameran står till en sparad vinkel, med vågrät horisont. */
function glideToView(bounds: ReturnType<typeof useBounds>, view: CameraView): void {
  bounds.refresh().clip();
  bounds.moveTo(view.position).lookAt({ target: view.target, up: [...WORLD_UP] });
}

function showView(view: CameraView, position: Vector3, controls: OrbitControlsLike): void {
  position.set(...view.position);
  controls.target.set(...view.target);
  controls.update();
}
