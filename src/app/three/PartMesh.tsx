import { useEffect, useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Path, Shape } from 'three';
import { isInsideAny, isInsideAt, splitAlongInsideRegions, splitAlongRegions } from './insideShading';
import { listPartEdges } from './partEdges';
import { useClickableCursor } from './clickableCursor';
import { isAddingToSelection } from './selectionClick';
import type { Polygon } from '../../core/geometry/polygon';
import type { Part } from '../../core/model/part';
import { vec2 } from '../../core/geometry/vector';
import { findPartIdAt } from '../ui/selectedArea';

interface PartMeshProps {
  part: Part;
  color: string;
  isSelected: boolean;
  /** Bara den här delen av ytan är markerad, t.ex. en gavel som är hopslagen med husets vägg. Saknas: hela delen. */
  selectedArea?: Polygon[];
  onSelect: (partId: string, isAdding: boolean) => void;
}

/** Nyckeln i `userData` som bär delens id, så att ramen runt en vald sektion hittar delen (`SectionOutlineEffect`). */
export const PART_ID_KEY = 'partId';
/** Färgen på det som är valt, gul som markeringen i panelen (ägarens val; grönt prövades och valdes bort). */
export const SELECTED_COLOR = '#d9a441';
/** Så ljus insidan av väggar och tak är jämfört med utsidan, så att det ser mörkt ut inne i huset. */
const INSIDE_SHADE = 0.45;
const INSIDE_TOLERANCE_MM = 1e-6;
/** Rör sig pekaren mer än så här i pixlar är det en vridning av vyn, inte ett tryck. */
export const TAP_MAX_MOVEMENT_PX = 6;

/** Extruderar delens kontur till materialtjockleken. Alla mått kommer från delen. */
export function PartMesh({ part, color, isSelected, selectedArea, onSelect }: PartMeshProps) {
  const { outline, holes, thickness, hasInsideAtZero = false, insideRegions } = part;
  const area = isSelected ? selectedArea : undefined;
  // Formen beror bara på konturen, hålen och tjockleken, så att en del som bara flyttas behåller den (`useStableShapes`).
  const geometry = useMemo(
    () => buildGeometry({ outline, holes, thickness, hasInsideAtZero, insideRegions }, area),
    [outline, holes, thickness, hasInsideAtZero, insideRegions, area],
  );
  // Färgen ligger i hörnen, så att bara den valda delen av ytan blir markerad.
  useEffect(() => paintCorners(geometry, color, isSelected, area), [geometry, color, isSelected, area]);
  const edges = useMemo(() => buildEdges({ outline, holes, thickness }), [outline, holes, thickness]);
  // React Three Fiber släpper bara formerna när delen tas bort, inte när de byts, så de gamla släpps här.
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => edges.dispose(), [edges]);
  const matrix = useMemo(() => new Matrix4().fromArray([...part.transform]), [part.transform]);
  const cursorHandlers = useClickableCursor();
  function handleClick(event: ThreeEvent<MouseEvent>) {
    if (event.delta > TAP_MAX_MOVEMENT_PX) return;
    // Bara den närmaste delen under fingret ska väljas, inte de bakom.
    event.stopPropagation();
    // På en hopslagen vägg väljs väggen man tryckte på, t.ex. tillbyggnadens gavel i husets vägg.
    const local = event.point.clone().applyMatrix4(matrix.clone().invert());
    onSelect(findPartIdAt(part, vec2(local.x, local.y)), isAddingToSelection(event.nativeEvent));
  }
  return (
    <mesh
      geometry={geometry}
      matrix={matrix}
      matrixAutoUpdate={false}
      castShadow
      receiveShadow
      onClick={handleClick}
      userData={{ [PART_ID_KEY]: part.id }}
      {...cursorHandlers}
    >
      <meshStandardMaterial color="#ffffff" roughness={0.85} vertexColors />
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#5a3313" />
      </lineSegments>
    </mesh>
  );
}

type PartShape = Pick<Part, 'outline' | 'holes' | 'thickness'>;

type ShadedShape = PartShape & Pick<Part, 'insideRegions'> & { hasInsideAtZero: boolean };

function buildGeometry(part: ShadedShape, selectedArea: Polygon[] | undefined): ExtrudeGeometry {
  // Med områden för insidan och för det som är markerat delas formen längs deras gränser, så att varje triangel färgas rätt.
  const whole = { outline: [...part.outline], holes: part.holes.map((hole) => [...hole]) };
  const pieces = splitAlongInsideRegions(whole, part.insideRegions).flatMap((piece) => splitAlongRegions(piece, selectedArea ?? []));
  const shapes = pieces.map((piece) => {
    const shape = new Shape();
    tracePolygon(shape, piece.outline);
    for (const hole of piece.holes) {
      const path = new Path();
      tracePolygon(path, hole);
      shape.holes.push(path);
    }
    return shape;
  });
  const geometry = new ExtrudeGeometry(shapes, { depth: part.thickness, bevelEnabled: false });
  geometry.userData.shades = shadeInside(geometry, part);
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  return geometry;
}

/** Ger varje hörn delens färg eller markeringens, gånger skuggan för insidan. */
function paintCorners(geometry: ExtrudeGeometry, color: string, isSelected: boolean, selectedArea: Polygon[] | undefined): void {
  const positions = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const shades = geometry.userData.shades as number[];
  const base = new Color(color);
  const selected = new Color(SELECTED_COLOR);
  for (let start = 0; start < positions.count; start += 3) {
    const x = (positions.getX(start) + positions.getX(start + 1) + positions.getX(start + 2)) / 3;
    const y = (positions.getY(start) + positions.getY(start + 1) + positions.getY(start + 2)) / 3;
    const isMarked = isSelected && (!selectedArea || isInsideAny(selectedArea, x, y));
    const paint = isMarked ? selected : base;
    for (let corner = start; corner < start + 3; corner++) {
      const shade = shades[corner] ?? 1;
      colors.setXYZ(corner, paint.r * shade, paint.g * shade, paint.b * shade);
    }
  }
  colors.needsUpdate = true;
}

/** En färgfaktor per hörn: mörkare på trianglarna som ligger i insidan, vid z = 0 eller i områdena för insidan. */
function shadeInside(geometry: ExtrudeGeometry, part: ShadedShape): number[] {
  const positions = geometry.getAttribute('position');
  const shades: number[] = [];
  const isAt = (start: number, z: number) => [0, 1, 2].every((offset) => Math.abs(positions.getZ(start + offset) - z) < INSIDE_TOLERANCE_MM);
  const centerOf = (start: number, axis: 'getX' | 'getY') => [0, 1, 2].reduce((sum, offset) => sum + positions[axis](start + offset), 0) / 3;
  for (let start = 0; start < positions.count; start += 3) {
    const regions = part.insideRegions;
    const side = isAt(start, 0) ? 'atZero' : isAt(start, part.thickness) ? 'atThickness' : undefined;
    const isInside = regions
      ? side !== undefined && isInsideAt(regions, side, centerOf(start, 'getX'), centerOf(start, 'getY'))
      : part.hasInsideAtZero && side === 'atZero';
    const shade = isInside ? INSIDE_SHADE : 1;
    shades.push(shade, shade, shade);
  }
  return shades;
}

function buildEdges(part: PartShape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(listPartEdges(part), 3));
  return geometry;
}

function tracePolygon(path: Path, polygon: Polygon): void {
  polygon.forEach((point, index) => (index === 0 ? path.moveTo(point.x, point.y) : path.lineTo(point.x, point.y)));
  path.closePath();
}
