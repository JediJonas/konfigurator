import { describe, expect, it } from 'vitest';
import { roundLineCorners } from '../../src/core/geometry/roundLineCorners';
import { vec3 } from '../../src/core/geometry/vector';

describe('roundLineCorners', () => {
  it('byter en topp mot en kurva som börjar och slutar före toppen och behåller ändarna', () => {
    const line = [vec3(-40, 0, 0), vec3(0, 20, 0), vec3(40, 0, 0)];
    const rounded = roundLineCorners(line, 3);
    expect(rounded[0]).toEqual(line[0]);
    expect(rounded[rounded.length - 1]).toEqual(line[2]);
    expect(rounded).not.toContainEqual(vec3(0, 20, 0));
    // Kurvan ligger under den skarpa toppen och börjar 3 mm från den längs sträckan.
    expect(Math.max(...rounded.map((point) => point.y))).toBeLessThan(20);
    const distances = rounded.map((point) => Math.hypot(point.x, point.y - 20));
    expect(Math.min(...distances)).toBeGreaterThan(0.5);
  });

  it('rundar de två hörnen vid en kort vågrät bit mellan två sluttande kanter, t.ex. över nocken', () => {
    const gable = [vec3(-45, 0, 0), vec3(-3, 42, 0), vec3(3, 42, 0), vec3(45, 0, 0)];
    const rounded = roundLineCorners(gable, 6);
    expect(rounded).not.toContainEqual(vec3(-3, 42, 0));
    expect(rounded).not.toContainEqual(vec3(3, 42, 0));
    expect(Math.max(...rounded.map((point) => point.y))).toBeLessThanOrEqual(42);
    // Ett vågrätt fönsterhörn på 90° rundas inte.
    const window = [vec3(0, 0, 0), vec3(0, 30, 0), vec3(30, 30, 0)];
    expect(roundLineCorners(window, 6)).toEqual(window);
  });

  it('lämnar andra hörn än toppar skarpa, t.ex. runt ett fönster', () => {
    const frame = [vec3(0, 0, 0), vec3(30, 0, 0), vec3(30, 30, 0), vec3(0, 30, 0), vec3(0, 0, 0)];
    expect(roundLineCorners(frame, 3)).toEqual(frame);
  });

  it('lämnar små svängar, som bitarna i en båge, som de är', () => {
    const arc = [0, 10, 20, 30].map((degrees) => vec3(Math.cos((degrees * Math.PI) / 180) * 20, Math.sin((degrees * Math.PI) / 180) * 20, 0));
    expect(roundLineCorners(arc, 3)).toEqual(arc);
  });

  it('lämnar en liten topp med korta sträckor, t.ex. på ett spetsbågefönster, som den är', () => {
    const small = [vec3(-6, 0, 0), vec3(0, 6, 0), vec3(6, 0, 0)];
    expect(roundLineCorners(small, 3)).toEqual(small);
  });

  it('rundar en sluten linjes topp också där den börjar', () => {
    const triangle = [vec3(0, 20, 0), vec3(40, 0, 0), vec3(-40, 0, 0), vec3(0, 20, 0)];
    const rounded = roundLineCorners(triangle, 3);
    expect(rounded[0]).toEqual(rounded[rounded.length - 1]);
    expect(rounded).not.toContainEqual(vec3(0, 20, 0));
    expect(rounded).toContainEqual(vec3(40, 0, 0));
  });
});
