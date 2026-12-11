import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { BeadGeometryData } from './edgeBeadGeometry';
import type { FloorOffset } from './plateCentering';

interface EdgeBeadMeshProps {
  data: BeadGeometryData;
  color: string;
  /** Samma flytt som delarna får för att stå mitt på fatet; randen räknas på delarna där de står i designen. */
  offset: FloorOffset;
}

/**
 * Randen längs husets ytterkanter, t.ex. kristyr. Räknas vid sidan av
 * (`designView.ts`) och visas bara här. Den går inte att trycka på, så ett
 * tryck når delen bakom.
 */
export function EdgeBeadMesh({ data, color, offset }: EdgeBeadMeshProps) {
  const geometry = useMemo(() => {
    const result = new BufferGeometry();
    result.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
    result.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
    result.setIndex(data.indices);
    return result;
  }, [data]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[offset.x, 0, offset.z]} castShadow raycast={() => null}>
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>
  );
}
