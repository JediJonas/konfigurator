import { describe, expect, it } from 'vitest';
import { mergeParallelSegments } from '../../src/core/geometry/mergeParallelSegments';
import { joinEdgeLines } from '../../src/core/geometry/joinEdgeLines';
import { vec3 } from '../../src/core/geometry/vector';

const MERGE_DISTANCE_MM = 7;

describe('parallella kanter', () => {
  it('flyttar två lika långa kanter till mitten', () => {
    const merged = mergeParallelSegments(
      [
        { start: vec3(0, 0, 0), end: vec3(0, 10, 0) },
        { start: vec3(5, 0, 0), end: vec3(5, 10, 0) },
      ],
      { mergeDistance: MERGE_DISTANCE_MM },
    );
    expect(merged).toEqual([{ start: vec3(2.5, 0, 0), end: vec3(2.5, 10, 0) }]);
  });

  // Hålens rand är flyttad 1,6 mm ut på ytan, så materialet mellan två hål är randens avstånd plus 3,2 mm.
  const INSET_MM = 1.6;
  const MAX_INSET_GAP_MM = 5;
  const holeEdgesWithGap = (gap: number) => [
    { start: vec3(0, 0, 0), end: vec3(0, 40, 0), inset: INSET_MM },
    { start: vec3(gap - 2 * INSET_MM, 0, 0), end: vec3(gap - 2 * INSET_MM, 40, 0), inset: INSET_MM },
  ];

  it('slår ihop kanterna runt två hål med en spröjs bredd mellan sig', () => {
    const merged = mergeParallelSegments(holeEdgesWithGap(5), { mergeDistance: MERGE_DISTANCE_MM, maxInsetGap: MAX_INSET_GAP_MM });
    expect(merged).toHaveLength(1);
  });

  it('låter två hål med mer än 5 mm mellan sig behålla var sin kant, fast kanterna ligger närmare än avståndet för hopslagning', () => {
    const merged = mergeParallelSegments(holeEdgesWithGap(10), { mergeDistance: MERGE_DISTANCE_MM, maxInsetGap: MAX_INSET_GAP_MM });
    expect(merged).toHaveLength(2);
  });

  it('räknar materialet också mellan ett hål och delens kant', () => {
    const outline = { start: vec3(0, 0, 0), end: vec3(0, 40, 0) };
    const holeEdgeAt = (gap: number) => ({ start: vec3(gap - INSET_MM, 0, 0), end: vec3(gap - INSET_MM, 40, 0), inset: INSET_MM });
    const options = { mergeDistance: MERGE_DISTANCE_MM, maxInsetGap: MAX_INSET_GAP_MM };
    expect(mergeParallelSegments([outline, holeEdgeAt(5)], options)).toHaveLength(1);
    expect(mergeParallelSegments([outline, holeEdgeAt(6)], options)).toHaveLength(2);
  });

  it('låter korta kanter gå upp i en lång bredvid, så att den långa förblir rak', () => {
    const long = { start: vec3(0, 0, 4), end: vec3(0, 40, 4) };
    const shorts = [0, 15, 30].map((y) => ({ start: vec3(0, y, 0), end: vec3(0, y + 10, 0) }));
    expect(mergeParallelSegments([...shorts, long], { mergeDistance: MERGE_DISTANCE_MM })).toEqual([long]);
  });
});

describe('skarvar', () => {
  it('fogar ihop ändar som nästan möts till en obruten linje', () => {
    const lines = joinEdgeLines(
      [
        [vec3(0, 0, 0), vec3(10, 0, 0)],
        [vec3(11, 1, 0), vec3(11, 10, 0)],
      ],
      MERGE_DISTANCE_MM,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveLength(3);
  });

  it('låter en rak kant behålla sin riktning när dess ände fogas till andra kanter', () => {
    // Hörnkanten står lodrätt; takets hörn ligger 1,7 mm vid sidan. Kanten förlängs längs sig själv och blir inte sned.
    const corner = [vec3(0, 0, 0), vec3(0, 100, 0)];
    const eaves = [
      [vec3(1.2, 102, -3), vec3(1.2, 102, 40)],
      [vec3(1.2, 102, -3), vec3(40, 102, -3)],
    ];
    const lines = joinEdgeLines([corner, ...eaves], MERGE_DISTANCE_MM);
    const cornerLine = lines.find((line) => line.some((point) => point.x === 0 && point.z === 0));
    expect(cornerLine?.every((point) => point.x === 0 && point.z === 0)).toBe(true);
  });

  it('låter två takkanter mötas i nockens höjd som en obruten linje utan att läggas ovanpå nockens sträng', () => {
    // Två takkanter slutar var sin sida om nocken, 2,8 mm från den, i nockens höjd. De blir en linje mellan ändarna.
    const ridge = [vec3(0, 112.8, -188), vec3(0, 112.8, -100)];
    const left = [vec3(-45.7, 70, -188), vec3(-2.8, 112.8, -188)];
    const right = [vec3(2.8, 112.8, -188), vec3(45.7, 70, -188)];
    const lines = joinEdgeLines([ridge, left, right], MERGE_DISTANCE_MM);
    const gable = lines.find((line) => line.length === 4);
    expect(gable).toEqual([left[0], left[1], right[0], right[1]]);
    expect(lines.flat().every((point) => point.y <= 112.8 + 1e-9)).toBe(true);
  });

  it('drar inte ut raka ändar till en punkt i luften där en kant är vågrät', () => {
    const wall = [vec3(0, 0, 0), vec3(0, 100, 0)];
    const eave = [vec3(1.2, 102, -3), vec3(40, 102, -3)];
    const other = [vec3(1.2, 102, -3), vec3(1.2, 102, 40)];
    const lines = joinEdgeLines([wall, eave, other], MERGE_DISTANCE_MM);
    expect(lines.flat().every((point) => point.y <= 102 + 1e-9)).toBe(true);
  });

  it('möts i skärningspunkten där två raka kanter korsar varandra', () => {
    const lines = joinEdgeLines(
      [
        [vec3(0, 0, 0), vec3(10, 0, 0)],
        [vec3(12, 2, 0), vec3(12, 10, 0)],
      ],
      MERGE_DISTANCE_MM,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContainEqual(vec3(12, 0, 0));
  });

  it('drar inte ihop korta bitar längs en båge till en klump', () => {
    // Fem korta bitar med små glapp: varje glapp fogas för sig.
    const pieces = Array.from({ length: 5 }, (_, index) => [vec3(index * 3, 0, 0), vec3(index * 3 + 2.5, 0, 0)]);
    const lines = joinEdgeLines(pieces, MERGE_DISTANCE_MM);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveLength(6);
    const xs = (lines[0] ?? []).map((point) => point.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });
});
