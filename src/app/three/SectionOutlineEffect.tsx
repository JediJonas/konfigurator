import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Box3,
  Color,
  DepthTexture,
  ExtrudeGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  Shape,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Camera, WebGLRenderer } from 'three';
import type { Polygon } from '../../core/geometry/polygon';
import type { Part } from '../../core/model/part';
import type { SectionOutline } from '../ui/sectionOutline';
import { SELECTED_COLOR } from './PartMesh';
import { MAX_OUTLINE_SEARCH_PX, OUTLINE_FRAGMENT_SHADER, OUTLINE_VERTEX_SHADER } from './outlineShader';
import { measurePixelRect } from './outlineRect';
import type { PixelRect } from './outlineRect';

/** Ramens bredd i CSS-pixlar, lika bred hur nära man än zoomar. */
const OUTLINE_WIDTH_CSS_PX = 5;
/** Med en prioritet över noll ritar React Three Fiber inte vyn själv, utan det görs här före ramen. */
const RENDER_PRIORITY = 1;

/**
 * Gul ram runt de ytterkanter av en vald sektion som syns (ägarens önskan),
 * i markeringens färg. Ritas ovanpå vyn efter varje bild: först en mask av det
 * som syns av sektionen, sedan ramen utanför masken (`outlineShader.ts`).
 * Ramen går inte genom det som skymmer sektionen och inte runt fönster- och
 * dörrhålen. Bara när en sektion är vald, så att vyn annars ritas som förut.
 */
export function SectionOutlineEffect({ outline, parts }: { outline: SectionOutline; parts: readonly Part[] }) {
  const invalidate = useThree((state) => state.invalidate);
  const resources = useMemo(() => createOutlineResources(), []);
  useEffect(() => () => resources.dispose(), [resources]);
  // Alla delar utan hål, så att man inte ser in genom fönstren i masken: sektionens vita och andra svarta.
  const solid = useMemo(
    () =>
      buildSolidScene(parts, (part) => ({
        area: [part.outline],
        material: outline.wholePartIds.has(part.id) ? resources.selectedMaterial : resources.otherMaterial,
      })),
    [parts, outline, resources],
  );
  useEffect(() => () => solid.dispose(), [solid]);
  // Sektionens del av en hopslagen del ritas ovanpå. Bara där, eftersom den dras närmare och då kan synas genom något som står tätt framför.
  const fill = useMemo(
    () =>
      buildSolidScene(parts, (part) => {
        const area = outline.areas.get(part.id);
        return area ? { area, material: resources.overlayMaterial } : undefined;
      }),
    [parts, outline, resources],
  );
  useEffect(() => () => fill.dispose(), [fill]);
  // Vyn ritas bara när något ändras, så den ritas om när ramen kommer, byts och försvinner.
  useEffect(() => {
    invalidate();
    return () => invalidate();
  }, [fill, invalidate]);
  useFrame((frame) => {
    frame.gl.render(frame.scene, frame.camera);
    renderOutline(frame, { solidScene: solid.scene, fillScene: fill.scene }, resources);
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
  overlayMaterial: MeshBasicMaterial;
  otherMaterial: MeshBasicMaterial;
  texelSize: Vector2;
  widthPx: { value: number };
  overlayScene: Scene;
  overlayCamera: OrthographicCamera;
  dispose: () => void;
}

function createOutlineResources(): OutlineResources {
  const target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1), minFilter: NearestFilter, magFilter: NearestFilter });
  const selectedMaterial = new MeshBasicMaterial({ color: '#ffffff' });
  // Sektionens del av en hopslagen del ritas en aning närmare än delen, så att den syns där den täcker delen.
  const overlayMaterial = new MeshBasicMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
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
    overlayMaterial,
    otherMaterial,
    texelSize,
    widthPx,
    overlayScene,
    overlayCamera: new OrthographicCamera(),
    dispose: () => {
      target.depthTexture?.dispose();
      target.dispose();
      for (const material of [selectedMaterial, overlayMaterial, otherMaterial, overlay]) material.dispose();
      geometry.dispose();
    },
  };
}

interface SolidArea {
  area: readonly Polygon[];
  material: MeshBasicMaterial;
}

/** Ytorna som `areaOf` ger på varje del, utan hål och lika tjocka som delen, för masken. */
function buildSolidScene(parts: readonly Part[], areaOf: (part: Part) => SolidArea | undefined): { scene: Scene; dispose: () => void } {
  const scene = new Scene();
  const geometries: ExtrudeGeometry[] = [];
  for (const part of parts) {
    const solid = areaOf(part);
    if (!solid) continue;
    const { area, material } = solid;
    const geometry = new ExtrudeGeometry(area.map(toShape), { depth: part.thickness, bevelEnabled: false });
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(new Matrix4().fromArray([...part.transform]));
    scene.add(mesh);
  }
  scene.updateMatrixWorld();
  return { scene, dispose: () => geometries.forEach((geometry) => geometry.dispose()) };
}

function toShape(polygon: Polygon): Shape {
  const shape = new Shape();
  polygon.forEach((point, index) => (index === 0 ? shape.moveTo(point.x, point.y) : shape.lineTo(point.x, point.y)));
  shape.closePath();
  return shape;
}

interface MaskScenes {
  /** Alla delar utan hål, sektionens vita och andra svarta. */
  solidScene: Scene;
  /** Sektionens del av hopslagna delar, vit. */
  fillScene: Scene;
}

function renderOutline({ gl, camera }: Frame, { solidScene, fillScene }: MaskScenes, resources: OutlineResources): void {
  const { target } = resources;
  const size = gl.getDrawingBufferSize(new Vector2());
  if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
  const clearColor = gl.getClearColor(new Color());
  const clearAlpha = gl.getClearAlpha();
  const autoClear = gl.autoClear;
  try {
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    // Först alla delar, sedan sektionens del av hopslagna delar ovanpå där den syns. Fatet och kristyren räknas inte, så ramen går runt husets fot också.
    gl.render(solidScene, camera);
    gl.autoClear = false;
    gl.render(fillScene, camera);
  } finally {
    gl.autoClear = autoClear;
    gl.setRenderTarget(null);
    gl.setClearColor(clearColor, clearAlpha);
  }
  const pixelRatio = gl.getPixelRatio();
  const widthPx = Math.min(OUTLINE_WIDTH_CSS_PX * pixelRatio, MAX_OUTLINE_SEARCH_PX - 1);
  const rect = measureSelectedRect(measureSelectedBox(solidScene, fillScene, resources.otherMaterial), camera, size, widthPx + 1);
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

/** Lådan runt sektionens ytor i masken: allt som inte är svart. */
function measureSelectedBox(solidScene: Scene, fillScene: Scene, otherMaterial: MeshBasicMaterial): Box3 {
  const box = new Box3().setFromObject(fillScene);
  for (const child of solidScene.children) {
    if (child instanceof Mesh && child.material !== otherMaterial) box.expandByObject(child);
  }
  return box;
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
