import { isAddingToSelection } from './selectionClick';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bounds, OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { Shape, ShapeGeometry, TOUCH, Vector2, Vector3 } from 'three';
import type { Camera, DirectionalLight, Group } from 'three';
import type { RefObject } from 'react';
import type { Polygon } from '../../core/geometry/polygon';
import type { Part } from '../../core/model/part';
import type { EdgeBead } from '../../core/model/domain';
import type { ViewRequest } from '../state/designStore';
import { CameraFitting } from './CameraFitting';
import { EdgeBeadMesh } from './EdgeBeadMesh';
import type { BeadBuffers } from '../rules/designView';
import { listInsideFloors } from './insideFloor';
import { PartMesh } from './PartMesh';
import type { PickArea } from './pickAreas';
import { PickAreaMesh } from './PickAreaMesh';
import type { SelectionHighlight } from '../ui/selectionHighlight';
import type { SectionOutline } from '../ui/sectionOutline';
import { SectionOutlineEffect } from './SectionOutlineEffect';
import { hasLightMoved, lightPositionForView } from './viewerLight';
import { requestShadowUpdate, updateShadowsOnRequest } from './shadowUpdates';
import { movingPixelRatio, SHARP_AGAIN_AFTER_MS } from './movingResolution';
import { cameraPositionOutsideParts, prepareClearanceParts } from './cameraClearance';
import { levelCameraHorizon } from './levelHorizon';
import type { ClearancePart } from './cameraClearance';
import type { CaptureOverview } from './OverviewCapture';
import { OverviewCapture, VIEWER_PLATE_FLAG, VIEWER_LIGHT_NAME } from './OverviewCapture';
import { measurePartsExtent, plateRadius, SHADOW_FLOOR_RADIUS_MM, shadowCameraBox } from './viewerFloor';
import type { ShadowCameraBox } from './viewerFloor';
import { measurePlateCenteringOffset, shiftParts, shiftPickAreas } from './plateCentering';
import { useStableShapes } from './stableShapes';

interface DesignViewProps {
  parts: Part[];
  color: string;
  /** Fylls med en funktion som tar översiktsbilden till PDF:en. */
  captureRef: RefObject<CaptureOverview | null>;
  /** Fylls med en funktion som centrerar huset och anpassar zoomen. */
  fitRef: RefObject<FitView | null>;
  /** Ändras när ett annat hus öppnas: kameran visar det med den sparade vinkeln, eller ställs in på det. */
  viewRequest: ViewRequest;
  /** Det som är valt, t.ex. en vägg, ett tak eller ett fönster; det visas i en annan färg. */
  highlight: SelectionHighlight;
  /** Sektionen som är vald, med en gul ram runt det som syns av den. */
  sectionOutline?: SectionOutline;
  /**
   * Anropas när man trycker på en del, eller på tomma ytan (utan id).
   * `isAdding` är sant med Ctrl, Cmd eller Shift nedtryckt, som lägger till i markeringen.
   */
  onSelectPart: (partId: string | undefined, isAdding?: boolean) => void;
  /** Ytor utan egen del som öppnar ett objekt, t.ex. fönsterhål. */
  pickAreas: PickArea[];
  /** Anropas när man trycker på en sådan yta. */
  onSelectInstance: (instanceId: string, isAdding?: boolean) => void;
  /** Randen längs ytterkanterna, t.ex. kristyr, när den ska visas. */
  edgeBead?: EdgeBead;
  /** Randens geometri, räknad vid sidan av för delarna som visas (`useDesignView`). */
  bead?: BeadBuffers;
  /** Anropas när man själv vrider, zoomar eller flyttar vyn, inte när vyn centreras. */
  onUserMoveView: () => void;
}

import { START_CAMERA_POSITION_MM, START_CAMERA_TARGET_MM } from './startCamera';
import type { FitView } from './CameraFitting';
export type { FitView };

/** Skuggans upplösning; rutan växer med skuggan så den behöver fler punkter än förr. */
const SHADOW_MAP_SIZE_PX = 2048;
/** Hur mörk skuggan är på bordet utanför fatet. */
const FLOOR_SHADOW_OPACITY = 0.2;
/** Golvet inne i huset: mörkare än fatet, som i skugga, och strax ovanför fatet (som ligger på −0,5 mm). */
const INSIDE_FLOOR_COLOR = '#5a4a3c';
/** 3D-vyns bakgrund: neutralt grå, en aning mörkare än sidan, så att den vita kristyren syns mot den (ägarens önskan, tidigare beige #e6d5c1). */
const BACKGROUND_COLOR = '#e3e1dd';
const INSIDE_FLOOR_HEIGHT_MM = -0.25;
/** Närmaste avstånd till vyns mittpunkt. Husets egna väggar och tak stoppar zoomen långt innan dess. */
const MIN_ORBIT_DISTANCE_MM = 20;

export function DesignView({
  parts: designParts,
  color,
  captureRef,
  fitRef,
  viewRequest,
  highlight,
  sectionOutline,
  onSelectPart,
  pickAreas: designPickAreas,
  onSelectInstance,
  edgeBead,
  bead,
  onUserMoveView,
}: DesignViewProps) {
  // Huset med alla tillbyggnader och sektioner står alltid mitt på fatet (ägarens önskan).
  const stableParts = useStableShapes(designParts);
  const offset = useMemo(() => measurePlateCenteringOffset(stableParts), [stableParts]);
  const parts = useMemo(() => shiftParts(stableParts, offset), [stableParts, offset]);
  const pickAreas = useMemo(() => shiftPickAreas(designPickAreas, offset), [designPickAreas, offset]);
  const partsRef = useRef<Group>(null);
  // Sant mellan att man tar tag i vyn och släpper. Ett tryck utan rörelse ändrar inte kameran och räknas inte.
  const isUserHoldingViewRef = useRef(false);
  const extent = useMemo(() => measurePartsExtent(parts), [parts]);
  const shadowBox = useMemo(() => shadowCameraBox(extent), [extent]);
  const insideFloors = useMemo(() => listInsideFloors(parts), [parts]);
  return (
    <Canvas
      // Ritar bara om när något ändras, vilket sparar batteri i mobilen.
      frameloop="demand"
      // Medan vyn rör sig ritas färre bildpunkter, och skärpan kommer tillbaka när den står still (`MovingResolution`).
      performance={{ debounce: SHARP_AGAIN_AFTER_MS }}
      // Vanliga mjuka kanter (PCFShadowMap). three.js har tagit bort PCFSoftShadowMap, som `shadows` utan värde ger.
      shadows="percentage"
      camera={{ position: START_CAMERA_POSITION_MM, fov: 40, near: 1, far: 5000 }}
      // Behövs för att kunna kopiera översiktsbilden till ritningens första sida.
      gl={{ preserveDrawingBuffer: true }}
      onPointerMissed={(event) => onSelectPart(undefined, isAddingToSelection(event))}
    >
      <color attach="background" args={[BACKGROUND_COLOR]} />
      <hemisphereLight args={['#fff8ee', '#8a7560', 1.2]} />
      <ViewerLight shadowBox={shadowBox} parts={parts} bead={edgeBead ? bead : undefined} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.5} receiveShadow userData={{ [VIEWER_PLATE_FLAG]: true }}>
        <circleGeometry args={[plateRadius(extent), 64]} />
        <meshStandardMaterial color="#fbfbf8" roughness={0.4} />
      </mesh>
      {insideFloors.map((floor, index) => (
        <InsideFloor key={index} floor={floor} />
      ))}
      {/* Osynligt bord under fatet som bara visar skuggan, så att den kan falla utanför fatet. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-1} receiveShadow>
        <circleGeometry args={[SHADOW_FLOOR_RADIUS_MM, 64]} />
        <shadowMaterial opacity={FLOOR_SHADOW_OPACITY} />
      </mesh>
      {/* Ramen glider kameran och ställer när- och fjärrgränsen; var kameran ska stå räknar cameraFit.ts. */}
      <Bounds margin={1.6}>
        <CameraFitting parts={parts} fitRef={fitRef} viewRequest={viewRequest} />
        <group ref={partsRef}>
          {parts.map((part) => (
            <PartMesh
              key={part.id}
              part={part}
              color={color}
              isSelected={highlight.partIds.has(part.id)}
              selectedArea={highlight.areas.get(part.id)}
              onSelect={onSelectPart}
            />
          ))}
        </group>
      </Bounds>
      {edgeBead && bead ? <EdgeBeadMesh data={bead} color={edgeBead.color} offset={offset} /> : null}
      {pickAreas.map((area, index) => (
        <PickAreaMesh key={`${area.instanceId}/${index}`} area={area} isSelected={highlight.pickInstanceIds.has(area.instanceId)} onSelect={onSelectInstance} />
      ))}
      {sectionOutline ? <SectionOutlineEffect outline={sectionOutline} /> : null}
      <OverviewCapture partsRef={partsRef} captureRef={captureRef} />
      <CameraClearance parts={parts} />
      <HorizonLeveling />
      <MovingResolution />
      <OrbitControls
        makeDefault
        regress
        target={START_CAMERA_TARGET_MM}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={MIN_ORBIT_DISTANCE_MM}
        maxDistance={1500}
        touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_ROTATE }}
        onStart={() => {
          isUserHoldingViewRef.current = true;
        }}
        onChange={() => {
          if (isUserHoldingViewRef.current) onUserMoveView();
        }}
        onEnd={() => {
          isUserHoldingViewRef.current = false;
        }}
      />
    </Canvas>
  );
}

/**
 * Håller kameran utanför huset: zoomar, vrider eller flyttar man vyn så att
 * kameran skulle hamna i en vägg eller ett tak, stannar den precis utanför.
 * Gäller mus, hjul och nyp i mobilen, eftersom alla går via kontrollernas
 * ändringshändelse. När måtten ändras flyttas kameran bara om huset har vuxit
 * runt den; annars står den kvar.
 */
function CameraClearance({ parts }: { parts: Part[] }) {
  const controls = useThree((state) => state.controls) as unknown as OrbitControlsLike | null;
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const clearanceParts = useMemo(() => prepareClearanceParts(parts), [parts]);

  useEffect(() => {
    if (!controls) return;
    const keepOutside = () => moveCameraOutside(camera, controls.target, clearanceParts);
    keepOutside();
    invalidate();
    controls.addEventListener('change', keepOutside);
    return () => controls.removeEventListener('change', keepOutside);
  }, [controls, camera, clearanceParts, invalidate]);
  return null;
}

/**
 * Ritar med färre bildpunkter (`movingPixelRatio`) per CSS-pixel medan man vrider
 * eller zoomar (kontrollerna sänker `performance.current`) och skarpt igen
 * när vyn har stått still en stund. Ställer duken direkt i stället för via
 * `setDpr`, eftersom React Three Fiber sätter tillbaka skärmens upplösning
 * varje gång duken ritas om av React.
 */
function MovingResolution() {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const isMoving = useThree((state) => state.performance.current < state.performance.max);
  const sharpRatio = useThree((state) => state.viewport.dpr);

  useEffect(() => {
    gl.setPixelRatio(isMoving ? movingPixelRatio(sharpRatio) : sharpRatio);
    invalidate();
  }, [gl, invalidate, isMoving, sharpRatio]);
  return null;
}

/**
 * Håller horisonten vågrät: varje gång vyn ändras, t.ex. när man scrollar
 * mitt i Centreras glidning, rättas kameran om den har börjat luta.
 */
function HorizonLeveling() {
  const controls = useThree((state) => state.controls) as unknown as OrbitControlsLike | null;
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!controls) return;
    const keepLevel = () => {
      if (levelCameraHorizon(camera, controls.target)) invalidate();
    };
    controls.addEventListener('change', keepLevel);
    return () => controls.removeEventListener('change', keepLevel);
  }, [controls, camera, invalidate]);
  return null;
}

interface OrbitControlsLike {
  target: Vector3;
  addEventListener: (type: 'change', listener: () => void) => void;
  removeEventListener: (type: 'change', listener: () => void) => void;
}

function moveCameraOutside(camera: Camera, target: Vector3, parts: ClearancePart[]): void {
  const position = cameraPositionOutsideParts(parts, target, camera.position);
  if (position === camera.position) return;
  camera.position.set(position.x, position.y, position.z);
}

/**
 * Riktat ljus med skugga som följer betraktaren, så att skuggan flyttar sig när man vrider fatet.
 * Skuggan räknas bara om när lampan har flyttat sig eller huset har ändrats, inte när man
 * bara zoomar, eftersom lampan står still då och skuggan ritar hela huset en gång till.
 */
function ViewerLight({ shadowBox, parts, bead }: { shadowBox: ShadowCameraBox; parts: Part[]; bead: BeadBuffers | undefined }) {
  const lightRef = useRef<DirectionalLight>(null);
  const controls = useThree((state) => state.controls) as unknown as { target: Vector3 } | null;
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    // Målet måste ligga i scenen för att ljusets riktning ska uppdateras.
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useEffect(() => updateShadowsOnRequest(gl), [gl]);

  // Huset eller skuggans ruta har ändrats: skuggan räknas om vid nästa bild.
  useEffect(() => {
    requestShadowUpdate(gl);
    invalidate();
  }, [gl, invalidate, parts, bead, shadowBox]);

  // Körs bara när vyn ritas om, alltså när kameran eller huset har ändrats.
  useFrame(({ camera, gl: renderer }) => {
    const light = lightRef.current;
    if (!light) return;
    const target = controls?.target ?? new Vector3(0, 0, 0);
    const position = lightPositionForView(camera.position, target);
    if (hasLightMoved({ position: light.position, target: light.target.position }, { position, target })) requestShadowUpdate(renderer);
    light.position.set(position.x, position.y, position.z);
    light.target.position.copy(target);
  });

  return (
    <directionalLight ref={lightRef} name={VIEWER_LIGHT_NAME} intensity={1.8} castShadow shadow-mapSize={[SHADOW_MAP_SIZE_PX, SHADOW_MAP_SIZE_PX]}>
      <orthographicCamera
        // Ny kamera när rutan ändras, så att skuggan räknas om med de nya gränserna.
        key={`${shadowBox.halfSizeMm}-${shadowBox.farMm}`}
        attach="shadow-camera"
        args={[-shadowBox.halfSizeMm, shadowBox.halfSizeMm, shadowBox.halfSizeMm, -shadowBox.halfSizeMm, 1, shadowBox.farMm]}
      />
    </directionalLight>
  );
}

/** Golvet inne i huset, mörkare än fatet, som i skugga. Ligger strax över fatet och under delarna. */
function InsideFloor({ floor }: { floor: Polygon }) {
  const geometry = useMemo(() => {
    // Polygonens y är världens z; planet vrids ner så att formens y pekar mot −z, därför byts tecknet.
    const shape = new Shape(floor.map((point) => new Vector2(point.x, -point.y)));
    return new ShapeGeometry(shape);
  }, [floor]);
  // React Three Fiber släpper bara formen när golvet tas bort, inte när den byts.
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} rotation-x={-Math.PI / 2} position-y={INSIDE_FLOOR_HEIGHT_MM}>
      <meshStandardMaterial color={INSIDE_FLOOR_COLOR} roughness={0.9} />
    </mesh>
  );
}
