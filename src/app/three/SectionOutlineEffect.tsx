import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Box3,
  Color,
  DepthTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Camera, Material, Object3D, WebGLRenderer } from 'three';
import type { SectionOutline } from '../ui/sectionOutline';
import { PART_ID_KEY, SELECTED_COLOR } from './PartMesh';
import { PICK_INSTANCE_ID_KEY } from './PickAreaMesh';
import { MAX_OUTLINE_SEARCH_PX, OUTLINE_FRAGMENT_SHADER, OUTLINE_VERTEX_SHADER } from './outlineShader';
import { measurePixelRect } from './outlineRect';
import type { PixelRect } from './outlineRect';

/** Ramens bredd i CSS-pixlar, lika bred hur nära man än zoomar. */
const OUTLINE_WIDTH_CSS_PX = 3;
/** Med en prioritet över noll ritar React Three Fiber inte vyn själv, utan det görs här före ramen. */
const RENDER_PRIORITY = 1;

/**
 * Gul ram runt de ytterkanter av en vald sektion som syns (ägarens önskan),
 * i markeringens färg. Ritas ovanpå vyn efter varje bild: först en mask av det
 * som syns av sektionen, sedan ramen utanför masken (`outlineShader.ts`).
 * Ramen går inte genom det som skymmer sektionen och inte runt fönster- och
 * dörrhålen. Bara när en sektion är vald, så att vyn annars ritas som förut.
 */
export function SectionOutlineEffect({ outline }: { outline: SectionOutline }) {
  const invalidate = useThree((state) => state.invalidate);
  const resources = useMemo(() => createOutlineResources(), []);
  useEffect(() => () => resources.dispose(), [resources]);
  // Vyn ritas bara när något ändras, så den ritas om när ramen kommer, byts och försvinner.
  useEffect(() => {
    invalidate();
    return () => invalidate();
  }, [outline, invalidate]);
  useFrame((frame) => {
    frame.gl.render(frame.scene, frame.camera);
    renderOutline(frame, outline, resources);
  }, RENDER_PRIORITY);
  return null;
}

interface Frame {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
}

interface OutlineResources {
  target: WebGLRenderTarget;
  selectedMaterial: MeshBasicMaterial;
  selectedHoleMaterial: MeshBasicMaterial;
  otherMaterial: MeshBasicMaterial;
  overlay: ShaderMaterial;
  texelSize: Vector2;
  widthPx: { value: number };
  overlayScene: Scene;
  overlayCamera: OrthographicCamera;
  dispose: () => void;
}

function createOutlineResources(): OutlineResources {
  const target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1), minFilter: NearestFilter, magFilter: NearestFilter });
  const selectedMaterial = new MeshBasicMaterial({ color: '#ffffff' });
  const selectedHoleMaterial = new MeshBasicMaterial({ color: '#ffffff', side: DoubleSide });
  const otherMaterial = new MeshBasicMaterial({ color: '#000000' });
  const texelSize = new Vector2();
  const widthPx = { value: OUTLINE_WIDTH_CSS_PX };
  const overlay = new ShaderMaterial({
    vertexShader: OUTLINE_VERTEX_SHADER,
    fragmentShader: OUTLINE_FRAGMENT_SHADER,
    uniforms: {
      maskTexture: { value: target.texture },
      depthTexture: { value: target.depthTexture },
      texelSize: { value: texelSize },
      widthPx,
      color: { value: new Color(SELECTED_COLOR) },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, overlay);
  quad.frustumCulled = false;
  const overlayScene = new Scene();
  overlayScene.add(quad);
  return {
    target,
    selectedMaterial,
    selectedHoleMaterial,
    otherMaterial,
    overlay,
    texelSize,
    widthPx,
    overlayScene,
    overlayCamera: new OrthographicCamera(),
    dispose: () => {
      target.depthTexture?.dispose();
      target.dispose();
      for (const material of [selectedMaterial, selectedHoleMaterial, otherMaterial, overlay]) material.dispose();
      geometry.dispose();
    },
  };
}

function renderOutline({ gl, scene, camera }: Frame, outline: SectionOutline, resources: OutlineResources): void {
  const { target } = resources;
  const size = gl.getDrawingBufferSize(new Vector2());
  if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
  const { restore, selectedBox } = prepareMask(scene, outline, resources);
  const background = scene.background;
  const clearColor = gl.getClearColor(new Color());
  const clearAlpha = gl.getClearAlpha();
  const autoClear = gl.autoClear;
  try {
    scene.background = null;
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(scene, camera);
  } finally {
    restore();
    scene.background = background;
    gl.setRenderTarget(null);
    gl.setClearColor(clearColor, clearAlpha);
  }
  const pixelRatio = gl.getPixelRatio();
  const widthPx = Math.min(OUTLINE_WIDTH_CSS_PX * pixelRatio, MAX_OUTLINE_SEARCH_PX - 1);
  const rect = measureSelectedRect(selectedBox, camera, size, widthPx + 1);
  if (!rect) return;
  resources.texelSize.set(1 / size.x, 1 / size.y);
  resources.widthPx.value = widthPx;
  gl.autoClear = false;
  // Saxen tar CSS-pixlar och räknar själv om till duken.
  gl.setScissor(rect.x / pixelRatio, rect.y / pixelRatio, rect.width / pixelRatio, rect.height / pixelRatio);
  gl.setScissorTest(true);
  gl.render(resources.overlayScene, resources.overlayCamera);
  gl.setScissorTest(false);
  gl.autoClear = autoClear;
}

/**
 * Gör scenen till en mask: sektionens delar och hål vita, andra delar svarta
 * och allt annat, t.ex. fatet, kristyren och kanternas linjer, dolt. Fatet
 * räknas inte, så att ramen går runt husets fot också. Ger en funktion som
 * ställer tillbaka scenen och lådan runt sektionen.
 */
function prepareMask(scene: Scene, outline: SectionOutline, resources: OutlineResources): { restore: () => void; selectedBox: Box3 } {
  const materials = new Map<Mesh, Material | Material[]>();
  const hidden: Object3D[] = [];
  const selectedBox = new Box3();
  scene.traverse((object) => {
    const partId = object.userData[PART_ID_KEY] as string | undefined;
    const pickInstanceId = object.userData[PICK_INSTANCE_ID_KEY] as string | undefined;
    if (object instanceof Mesh && partId !== undefined) {
      const isSelected = outline.partIds.has(partId);
      materials.set(object, object.material);
      object.material = isSelected ? resources.selectedMaterial : resources.otherMaterial;
      if (isSelected) selectedBox.expandByObject(object);
    } else if (object instanceof Mesh && pickInstanceId !== undefined && outline.instanceIds.has(pickInstanceId)) {
      materials.set(object, object.material);
      object.material = resources.selectedHoleMaterial;
    } else if (object.visible && isDrawn(object)) {
      hidden.push(object);
      object.visible = false;
    }
  });
  return {
    selectedBox,
    restore: () => {
      for (const [mesh, material] of materials) mesh.material = material;
      for (const object of hidden) object.visible = true;
    },
  };
}

function isDrawn(object: Object3D): boolean {
  return 'isMesh' in object || 'isLine' in object || 'isPoints' in object || 'isSprite' in object;
}

/** Området på duken där ramen kan hamna: lådan runt sektionen med ramens bredd runt. Hela duken när kameran står inne i lådan. */
function measureSelectedRect(box: Box3, camera: Camera, size: Vector2, marginPx: number): PixelRect | undefined {
  if (box.isEmpty()) return undefined;
  const canvas = { width: size.x, height: size.y };
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (index) => new Vector3(index & 1 ? box.max.x : box.min.x, index & 2 ? box.max.y : box.min.y, index & 4 ? box.max.z : box.min.z),
  );
  const isBehindCamera = corners.some((corner) => corner.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0);
  if (isBehindCamera) return { x: 0, y: 0, ...canvas };
  return measurePixelRect(
    corners.map((corner) => corner.project(camera)),
    canvas,
    marginPx,
  );
}
