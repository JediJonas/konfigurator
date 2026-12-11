import { describe, expect, it } from 'vitest';
import { keepUnchangedShapes } from '../../src/app/three/stableShapes';
import { identityMatrix, translationMatrix } from '../../src/core/geometry/matrix';
import { vec2, vec3 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';

const square = (size: number) => [vec2(0, 0), vec2(size, 0), vec2(size, size), vec2(0, size)];

function part(id: string, size: number, holeSize?: number): Part {
  return {
    id,
    sourceInstanceId: id,
    labelKey: id,
    outline: square(size),
    holes: holeSize ? [square(holeSize)] : [],
    thickness: 4,
    transform: identityMatrix(),
    buildStep: 1,
  };
}

describe('delar med oförändrad form', () => {
  it('behåller förra konturen och hålen när de är lika, även när delen har flyttats', () => {
    const before = [part('wall', 100, 20)];
    const moved = { ...part('wall', 100, 20), transform: translationMatrix(vec3(5, 0, 0)) };
    const [after] = keepUnchangedShapes(before, [moved]);
    expect(after?.outline).toBe(before[0]?.outline);
    expect(after?.holes).toBe(before[0]?.holes);
    expect(after?.transform).toBe(moved.transform);
  });

  it('tar den nya konturen eller de nya hålen när de har ändrats', () => {
    const before = [part('wall', 100, 20), part('roof', 50)];
    const next = [part('wall', 100, 30), part('roof', 60)];
    const [wall, roof] = keepUnchangedShapes(before, next);
    expect(wall?.outline).toBe(before[0]?.outline);
    expect(wall?.holes).toBe(next[0]?.holes);
    expect(roof?.outline).toBe(next[1]?.outline);
  });

  it('lämnar nya delar som de är', () => {
    const next = [part('door', 30)];
    expect(keepUnchangedShapes([part('wall', 100)], next)[0]).toBe(next[0]);
  });
});
