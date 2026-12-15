/** Lampans läge räknat från betraktaren: lite till höger, framför huset och snett ovanför, i mm. */
export const LIGHT_OFFSET_FROM_VIEWER_MM = { right: 260, towardViewer: 300, up: 500 } as const;

interface Point3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Lampan står still i förhållande till den som tittar, som en lampa i rummet
 * medan man vrider fatet. Bara vridningen runt huset (inte höjden) räknas, så
 * att ljuset kommer ovanifrån även när man tittar rakt ner.
 */
export function lightPositionForView(camera: Point3, target: Point3): Point3 {
  const azimuth = Math.atan2(camera.x - target.x, camera.z - target.z);
  const right = { x: Math.cos(azimuth), z: -Math.sin(azimuth) };
  const towardViewer = { x: Math.sin(azimuth), z: Math.cos(azimuth) };
  const offset = LIGHT_OFFSET_FROM_VIEWER_MM;
  return {
    x: target.x + right.x * offset.right + towardViewer.x * offset.towardViewer,
    y: target.y + offset.up,
    z: target.z + right.z * offset.right + towardViewer.z * offset.towardViewer,
  };
}

/** Så lite får lampan flytta sig utan att skuggan räknas om; zoomen ger avrundningsfel i vinkeln. */
const LIGHT_MOVE_TOLERANCE_MM = 1e-3;

/** Var lampan står och vart den lyser. */
export interface LightPose {
  position: Point3;
  target: Point3;
}

/**
 * Om lampan står någon annanstans än förra bilden, t.ex. när man vrider vyn
 * eller efter översiktsbilden. Då måste skuggan räknas om; zoomar man bara
 * står lampan still och skuggan är densamma.
 */
export function hasLightMoved(previous: LightPose, next: LightPose): boolean {
  return !isSamePoint(previous.position, next.position) || !isSamePoint(previous.target, next.target);
}

function isSamePoint(a: Point3, b: Point3): boolean {
  return Math.abs(a.x - b.x) < LIGHT_MOVE_TOLERANCE_MM && Math.abs(a.y - b.y) < LIGHT_MOVE_TOLERANCE_MM && Math.abs(a.z - b.z) < LIGHT_MOVE_TOLERANCE_MM;
}
