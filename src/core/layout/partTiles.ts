import type { Mm, Vec2 } from '../geometry/vector';
import type { Rect } from './paper';

/** Överlappning mellan bitarna när en del är större än en sida, SPEC.md avsnitt 9. */
export const TILE_OVERLAP_MM = 10;

/** Vilken bit av en stor del, numrerad radvis från 1. */
export interface TilePosition {
  index: number;
  total: number;
  column: number;
  row: number;
  columns: number;
  rows: number;
}

/** En bit av en stor del: dess plats i rutnätet och den del av delen som syns på biten. */
export interface Tile {
  position: TilePosition;
  /** Bitens fönster i delens koordinater (y nedåt), högst så stort som sidans ritbara yta. */
  window: Rect;
}

/** Hur många bitar som behövs längs en led, med överlappning mellan bitarna. */
export function countTilesAlong(length: Mm, window: Mm): number {
  return Math.max(1, Math.ceil((length - TILE_OVERLAP_MM) / (window - TILE_OVERLAP_MM)));
}

/**
 * Delar en del som är större än sidan i bitar. Bitarna i sista kolumnen och
 * raden är bara så stora som det som är kvar av delen, så att resten av sidan
 * kan användas till annat.
 */
export function cutIntoTiles(size: { width: Mm; height: Mm }, area: Rect): Tile[] {
  const columns = countTilesAlong(size.width, area.width);
  const rows = countTilesAlong(size.height, area.height);
  const step = { x: area.width - TILE_OVERLAP_MM, y: area.height - TILE_OVERLAP_MM };
  const tiles: Tile[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = column * step.x;
      const y = row * step.y;
      tiles.push({
        position: { index: tiles.length + 1, total: columns * rows, column, row, columns, rows },
        window: { x, y, width: Math.min(area.width, size.width - x), height: Math.min(area.height, size.height - y) },
      });
    }
  }
  return tiles;
}

/** Streckade skarvlinjer mitt i överlappningen mot grannbitarna, längs bitens kanter på sidan. */
export function listJoinLines(position: TilePosition, clip: Rect): { from: Vec2; to: Vec2 }[] {
  const half = TILE_OVERLAP_MM / 2;
  const left = clip.x + half;
  const right = clip.x + clip.width - half;
  const top = clip.y + half;
  const bottom = clip.y + clip.height - half;
  const lines: { from: Vec2; to: Vec2 }[] = [];
  if (position.column > 0) lines.push({ from: { x: left, y: clip.y }, to: { x: left, y: clip.y + clip.height } });
  if (position.column < position.columns - 1) lines.push({ from: { x: right, y: clip.y }, to: { x: right, y: clip.y + clip.height } });
  if (position.row > 0) lines.push({ from: { x: clip.x, y: top }, to: { x: clip.x + clip.width, y: top } });
  if (position.row < position.rows - 1) lines.push({ from: { x: clip.x, y: bottom }, to: { x: clip.x + clip.width, y: bottom } });
  return lines;
}
