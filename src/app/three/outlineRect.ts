/** Ett område på duken i bildpunkter, med origo nere till vänster som i WebGL. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface NdcPoint {
  x: number;
  y: number;
}

/**
 * Området på duken som punkterna täcker, i normaliserade koordinater (−1 till 1),
 * utökat med `marginPx` åt alla håll och begränsat till duken. Ramen runt en vald
 * sektion ritas bara där, så att resten av duken inte behöver sökas igenom.
 * Ger ingenting när området ligger helt utanför duken.
 */
export function measurePixelRect(points: readonly NdcPoint[], canvas: { width: number; height: number }, marginPx: number): PixelRect | undefined {
  if (points.length === 0) return undefined;
  const toPixelX = (x: number) => ((x + 1) / 2) * canvas.width;
  const toPixelY = (y: number) => ((y + 1) / 2) * canvas.height;
  const left = Math.max(0, Math.floor(Math.min(...points.map((point) => toPixelX(point.x))) - marginPx));
  const right = Math.min(canvas.width, Math.ceil(Math.max(...points.map((point) => toPixelX(point.x))) + marginPx));
  const bottom = Math.max(0, Math.floor(Math.min(...points.map((point) => toPixelY(point.y))) - marginPx));
  const top = Math.min(canvas.height, Math.ceil(Math.max(...points.map((point) => toPixelY(point.y))) + marginPx));
  if (right <= left || top <= bottom) return undefined;
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}
