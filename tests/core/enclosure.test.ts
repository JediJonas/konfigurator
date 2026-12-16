import { describe, expect, it } from 'vitest';
import { isEnclosed, prepareEnclosureParts } from '../../src/core/geometry/enclosure';
import { basisMatrix } from '../../src/core/geometry/matrix';
import { vec2, vec3 } from '../../src/core/geometry/vector';
import type { Vec3 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';

const THICKNESS_MM = 4;
const DISTANCE_MM = 10;
const rectangle = (x: number, y: number, width: number, height: number) => [vec2(x, y), vec2(x + width, y), vec2(x + width, y + height), vec2(x, y + height)];

function plate(id: string, axes: { u: Vec3; v: Vec3; normal: Vec3; origin: Vec3 }, outline = rectangle(-50, -50, 100, 100)): Part {
  return {
    id,
    sourceInstanceId: id,
    labelKey: id,
    outline,
    holes: [],
    thickness: THICKNESS_MM,
    transform: basisMatrix(axes.u, axes.v, axes.normal, axes.origin),
    buildStep: 1,
  };
}

/** Fyra väggar och ett tak runt origo; taket börjar `roofStartMm` vid sidan av punkten ovanför origo. */
function boxAroundOrigin(roofStartMm: number): Part[] {
  const [x, y, z] = [vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1)];
  return [
    plate('right', { u: y, v: z, normal: x, origin: vec3(DISTANCE_MM, 0, 0) }),
    plate('left', { u: y, v: z, normal: x, origin: vec3(-DISTANCE_MM - THICKNESS_MM, 0, 0) }),
    plate('front', { u: x, v: y, normal: z, origin: vec3(0, 0, DISTANCE_MM) }),
    plate('back', { u: x, v: y, normal: z, origin: vec3(0, 0, -DISTANCE_MM - THICKNESS_MM) }),
    plate('roof', { u: x, v: z, normal: y, origin: vec3(0, DISTANCE_MM, 0) }, rectangle(roofStartMm, -50, 100, 100)),
  ];
}

/**
 * En låda utan lock framför en hög vägg, med ett tak som skjuter ut från väggen
 * över punkten men inte över lådans kanter, som en takterrass under ett takutsprång.
 */
function terraceUnderOverhang(): Part[] {
  const [x, y, z] = [vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1)];
  const low = rectangle(-50, -50, 100, 50 + DISTANCE_MM / 2);
  return [
    plate('wall', { u: x, v: y, normal: z, origin: vec3(0, 0, -DISTANCE_MM - THICKNESS_MM) }),
    plate('front', { u: x, v: y, normal: z, origin: vec3(0, 0, DISTANCE_MM * 3) }, low),
    plate('right', { u: y, v: z, normal: x, origin: vec3(DISTANCE_MM, 0, 0) }, rectangle(-50, -DISTANCE_MM, 50 + DISTANCE_MM / 2, DISTANCE_MM * 4)),
    plate(
      'left',
      { u: y, v: z, normal: x, origin: vec3(-DISTANCE_MM - THICKNESS_MM, 0, 0) },
      rectangle(-50, -DISTANCE_MM, 50 + DISTANCE_MM / 2, DISTANCE_MM * 4),
    ),
    plate('overhang', { u: x, v: z, normal: y, origin: vec3(0, DISTANCE_MM, 0) }, rectangle(-50, -DISTANCE_MM, 100, DISTANCE_MM * 1.5)),
  ];
}

describe('instängda punkter', () => {
  it('är instängd när strålarna åt alla håll utom ner träffar en del', () => {
    expect(isEnclosed(vec3(0, 0, 0), prepareEnclosureParts(boxAroundOrigin(-50)))).toBe(true);
  });

  it('räknar en stråle som går precis utanför en dels kant som träff, även med lådan runt delen', () => {
    expect(isEnclosed(vec3(0, 0, 0), prepareEnclosureParts(boxAroundOrigin(0.03)))).toBe(true);
  });

  it('är inte instängd när strålen uppåt går förbi taket', () => {
    expect(isEnclosed(vec3(0, 0, 0), prepareEnclosureParts(boxAroundOrigin(0.2)))).toBe(false);
  });

  it('är inte instängd under ett takutsprång över en låda utan lock, som syns snett uppifrån', () => {
    expect(isEnclosed(vec3(0, 0, 0), prepareEnclosureParts(terraceUnderOverhang()))).toBe(false);
  });
});
