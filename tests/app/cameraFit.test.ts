import { describe, expect, it } from 'vitest';
import { FIT_MARGIN_SHARE, fitCameraToParts } from '../../src/app/three/cameraFit';
import type { CameraFrame } from '../../src/app/three/cameraFit';
import { transformPoint } from '../../src/core/geometry/matrix';
import { cross3, dot3, vec3 } from '../../src/core/geometry/vector';
import type { Vec3 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';
import { castleDesign, houseWithTower, TOWER_PARAMS } from '../domains/neighborFixtures';

const START_POSITION = vec3(260, 230, 340);
const DESKTOP: CameraFrame = { position: START_POSITION, up: vec3(0, 1, 0), verticalFovDegrees: 40, aspectRatio: 1.6 };
const PHONE: CameraFrame = { ...DESKTOP, aspectRatio: 0.55 };

/** Var delarnas hörn hamnar i bilden, från −1 till 1 i båda led. */
function measureScreenBox(parts: Part[], frame: CameraFrame) {
  const fitted = fitCameraToParts(parts, frame)!;
  const back = normalize(sub(fitted.position, fitted.target));
  const right = normalize(cross3(frame.up, back));
  const up = cross3(back, right);
  const tanVertical = Math.tan((frame.verticalFovDegrees * Math.PI) / 360);
  const tanHorizontal = tanVertical * frame.aspectRatio;
  const screen = parts.flatMap((part) =>
    part.outline.flatMap((point) =>
      [0, part.thickness].map((depth) => {
        const offset = sub(transformPoint(part.transform, vec3(point.x, point.y, depth)), fitted.position);
        const forward = -dot3(offset, back);
        return { x: dot3(offset, right) / (forward * tanHorizontal), y: dot3(offset, up) / (forward * tanVertical) };
      }),
    ),
  );
  const xs = screen.map((point) => point.x);
  const ys = screen.map((point) => point.y);
  return { fitted, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return vec3(a.x - b.x, a.y - b.y, a.z - b.z);
}

function normalize(a: Vec3): Vec3 {
  const length = Math.hypot(a.x, a.y, a.z);
  return vec3(a.x / length, a.y / length, a.z / length);
}

const EDGE = 1 - 2 * FIT_MARGIN_SHARE;

describe('Centrera fyller bilden med en liten marginal', () => {
  const designs = {
    hus: designWithExtensions(),
    'hus med torn': houseWithTower(TOWER_PARAMS),
    borg: castleDesign(),
  };
  for (const [name, design] of Object.entries(designs)) {
    for (const [screenName, frame] of Object.entries({ dator: DESKTOP, mobil: PHONE })) {
      it(`${name} på ${screenName}: allt syns och den trängsta kanten har marginalen`, () => {
        const box = measureScreenBox(buildParts(design, gingerbreadDomain), frame);
        for (const value of [box.minX, box.minY]) expect(value).toBeGreaterThanOrEqual(-EDGE - 1e-6);
        for (const value of [box.maxX, box.maxY]) expect(value).toBeLessThanOrEqual(EDGE + 1e-6);
        const tightest = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2;
        expect(tightest).toBeGreaterThan(EDGE - 0.01);
        // Huset står mitt i bilden.
        expect(Math.abs(box.minX + box.maxX)).toBeLessThan(0.02);
        expect(Math.abs(box.minY + box.maxY)).toBeLessThan(0.02);
      });
    }
  }

  it('behåller riktningen från husets mitt mot kameran', () => {
    const parts = buildParts(designWithExtensions(), gingerbreadDomain);
    const { fitted } = measureScreenBox(parts, DESKTOP);
    const points = parts.flatMap((part) => part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, 0))));
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
    const center = vec3(middle(points.map((p) => p.x)), middle(points.map((p) => p.y)), middle(points.map((p) => p.z)));
    const before = normalize(sub(START_POSITION, center));
    const after = normalize(sub(fitted.position, fitted.target));
    expect(dot3(before, after)).toBeGreaterThan(0.999);
  });

  it('håller huset fritt från knapparna upptill och tipset nertill', () => {
    const frame: CameraFrame = { ...PHONE, coveredTopShare: 0.1, coveredBottomShare: 0.05 };
    const box = measureScreenBox(buildParts(houseWithTower(TOWER_PARAMS), gingerbreadDomain), frame);
    const margin = 2 * FIT_MARGIN_SHARE;
    expect(box.maxY).toBeLessThanOrEqual(1 - 0.2 - margin + 1e-6);
    expect(box.minY).toBeGreaterThanOrEqual(-1 + 0.1 + margin - 1e-6);
    const fillsHeight = box.maxY - box.minY > 2 - 0.3 - 2 * margin - 0.02;
    const fillsWidth = box.maxX - box.minX > 2 - 2 * margin - 0.02;
    expect(fillsHeight || fillsWidth).toBe(true);
  });

  it('ger inget läge utan delar', () => {
    expect(fitCameraToParts([], DESKTOP)).toBeUndefined();
  });
});
