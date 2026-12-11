import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry } from 'three';
import type { BeadBuffers } from '../rules/designView';
import type { FloorOffset } from './plateCentering';

interface EdgeBeadMeshProps {
  data: BeadBuffers;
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
    result.setAttribute('position', new BufferAttribute(data.positions, 3));
    result.setAttribute('normal', new BufferAttribute(data.normals, 3));
    result.setIndex(new BufferAttribute(data.indices, 1));
    return result;
  }, [data]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[offset.x, 0, offset.z]} castShadow raycast={() => null}>
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>
  );
}
