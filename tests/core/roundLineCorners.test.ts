import { describe, expect, it } from 'vitest';
import { roundLineCorners } from '../../src/core/geometry/roundLineCorners';
import { vec3 } from '../../src/core/geometry/vector';

describe('roundLineCorners', () => {
  it('byter ett rätt hörn mot en kurva som börjar och slutar före hörnet och behåller ändarna', () => {
    const line = [vec3(0, 0, 0), vec3(20, 0, 0), vec3(20, 20, 0)];
    const rounded = roundLineCorners(line, 3);
    expect(rounded[0]).toEqual(line[0]);
    expect(rounded[rounded.length - 1]).toEqual(line[2]);
    expect(rounded).toContainEqual(vec3(17, 0, 0));
    expect(rounded).toContainEqual(vec3(20, 3, 0));
    expect(rounded).not.toContainEqual(vec3(20, 0, 0));
    // Kurvan ligger innanför hörnet.
    expect(rounded.every((point) => point.x <= 20 && point.y >= 0)).toBe(true);
  });

  it('lämnar små svängar, som bitarna i en båge, som de är', () => {
    const arc = [0, 10, 20, 30].map((degrees) => vec3(Math.cos((degrees * Math.PI) / 180) * 20, Math.sin((degrees * Math.PI) / 180) * 20, 0));
    expect(roundLineCorners(arc, 3)).toEqual(arc);
  });

  it('rundar en sluten linje också där den börjar och håller den sluten', () => {
    const square = [vec3(0, 0, 0), vec3(20, 0, 0), vec3(20, 20, 0), vec3(0, 20, 0), vec3(0, 0, 0)];
    const rounded = roundLineCorners(square, 3);
    expect(rounded[0]).toEqual(rounded[rounded.length - 1]);
    expect(rounded).not.toContainEqual(vec3(0, 0, 0));
    expect(rounded.length).toBeGreaterThan(square.length * 3);
  });

  it('tar högst en del av en kort sträcka så att hörn intill varandra inte överlappar', () => {
    const rounded = roundLineCorners([vec3(0, 0, 0), vec3(4, 0, 0), vec3(4, 4, 0)], 3);
    expect(rounded.every((point) => point.x >= 0 && point.x <= 4 && point.y >= 0 && point.y <= 4)).toBe(true);
    expect(rounded).toContainEqual(vec3(4 - 1.8, 0, 0));
  });
});
