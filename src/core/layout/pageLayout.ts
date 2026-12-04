import type { Polygon } from '../geometry/polygon';
import { boundsHeight, boundsOf, boundsWidth, rotatePolygonQuarter, translatePolygon } from '../geometry/polygon';
import type { Mm, Vec2 } from '../geometry/vector';
import type { PartGroup } from './partGroups';
import type { PaperFormat, Rect } from './paper';
import { drawableArea } from './paper';
import type { Tile, TilePosition } from './partTiles';
import { countTilesAlong, cutIntoTiles, listJoinLines } from './partTiles';

export { TILE_OVERLAP_MM } from './partTiles';

/** Plats ovanför varje del för nummer, namn och antal. */
export const LABEL_BLOCK_MM = 12;
/** Luft mellan delar på samma sida. */
export const PART_SPACING_MM = 6;
/** Fler bitar än så får ingen del; ger sidorna en ordning efter delens nummer och bitens. */
const TILE_KEY_SPAN = 10_000;

/** En del (eller en bit av en del) placerad på en sida. Koordinater i mm med y nedåt. */
export interface PlacedShape {
  group: PartGroup;
  outline: Polygon;
  holes: Polygon[];
  isRotated: boolean;
  /** Var etiketten börjar. Saknas för en bit som fyller sidans höjd; den har etiketten i sidfoten. */
  labelAt?: Vec2;
  tile?: TileInfo;
}

export interface TileInfo {
  index: number;
  total: number;
  column: number;
  row: number;
  /** Streckade skarvlinjer, mitt i överlappningen mot grannbitarna. */
  joinLines: { from: Vec2; to: Vec2 }[];
  clip: Rect;
}

export interface PartsPage {
  shapes: PlacedShape[];
}

interface Piece {
  group: PartGroup;
  outline: Polygon;
  holes: Polygon[];
  isRotated: boolean;
  width: Mm;
  height: Mm;
}

/** Hur bred en dels etikett blir, i mm; för en bit av en stor del med bitens nummer. */
export type MeasureLabel = (group: PartGroup, tile?: TilePosition) => Mm;

/** Något som ställs på en hylla: en hel del eller en bit av en stor del. */
interface ShelfItem {
  piece: Piece;
  tile?: Tile;
  width: Mm;
  height: Mm;
  /** Etiketten står ovanför; en bit som fyller sidans höjd har den i sidfoten i stället. */
  hasLabel: boolean;
  /** Bredden på hyllan: delen eller dess etikett, det som är bredast. */
  slotWidth: Mm;
}

/**
 * Fördelar delarna på sidor i hyllor. En stor del delas i bitar med
 * överlappning, och bitar som inte fyller sidan delar den med andra bitar och
 * delar, så att ritningen får så få sidor som möjligt. En smal del får lika
 * mycket plats på hyllan som sin etikett, så att etiketterna inte går in i
 * varandra.
 */
export function layoutPartPages(groups: readonly PartGroup[], paper: PaperFormat, measureLabel: MeasureLabel = () => 0): PartsPage[] {
  const area = drawableArea(paper);
  const pieces = groups.map((group) => orientPiece(group, area));
  const slotWidth = (piece: Piece, width: Mm, tile?: TilePosition) => Math.min(area.width, Math.max(width, measureLabel(piece.group, tile)));
  const wholeItems: ShelfItem[] = pieces
    .filter((piece) => fitsOnPage(piece, area))
    .map((piece) => ({ piece, width: piece.width, height: piece.height, hasLabel: true, slotWidth: slotWidth(piece, piece.width) }));
  const tileItems: ShelfItem[] = pieces
    .filter((piece) => !fitsOnPage(piece, area))
    .flatMap((piece) =>
      cutIntoTiles(piece, area).map((tile) => {
        const { width, height } = tile.window;
        const hasLabel = height + LABEL_BLOCK_MM <= area.height;
        return { piece, tile, width, height, hasLabel, slotWidth: hasLabel ? slotWidth(piece, width, tile.position) : width };
      }),
    );
  return packOnShelves([...wholeItems, ...tileItems], area);
}

function fitsOnPage(piece: Piece, area: Rect): boolean {
  return piece.width <= area.width && piece.height + LABEL_BLOCK_MM <= area.height;
}

/** Vrider delen 90° om den då ryms på en sida, eller på färre sidor. */
function orientPiece(group: PartGroup, area: Rect): Piece {
  const upright = toPiece(group, group.outline, group.holes, false);
  const turned = toPiece(group, rotatePolygonQuarter(group.outline), group.holes.map(rotatePolygonQuarter), true);
  return countTiles(turned, area) < countTiles(upright, area) ? turned : upright;
}

function toPiece(group: PartGroup, outline: Polygon, holes: Polygon[], isRotated: boolean): Piece {
  // Flyttar till origo igen och vänder y, eftersom sidan har y nedåt.
  const bounds = boundsOf(outline);
  const flip = (polygon: Polygon) => polygon.map((p) => ({ x: p.x - bounds.minX, y: bounds.maxY - p.y }));
  return { group, outline: flip(outline), holes: holes.map(flip), isRotated, width: boundsWidth(bounds), height: boundsHeight(bounds) };
}

function countTiles(piece: Piece, area: Rect): number {
  if (fitsOnPage(piece, area)) return 1;
  return countTilesAlong(piece.width, area.width) * countTilesAlong(piece.height, area.height);
}

interface Shelf {
  y: Mm;
  height: Mm;
  /** Var nästa del på hyllan börjar. */
  x: Mm;
}

interface OpenPage {
  page: PartsPage;
  shelves: Shelf[];
}

/**
 * Hyllpackning, högsta först: varje del läggs på första hyllan på någon sida
 * där den ryms, annars på en ny hylla på första sidan med plats, annars på en
 * ny sida. Så fylls också den tomma ytan på sidor med låga bitar av stora delar.
 */
function packOnShelves(items: ShelfItem[], area: Rect): PartsPage[] {
  const pages: OpenPage[] = [];
  const sorted = [...items].sort((a, b) => itemHeight(b) - itemHeight(a));
  for (const item of sorted) {
    const candidates = pages.filter((open) => canTakeItem(open, item));
    const onShelf = candidates.flatMap((open) => open.shelves.map((shelf) => ({ open, shelf }))).find(({ shelf }) => shelf.x + item.slotWidth <= area.width && itemHeight(item) <= shelf.height);
    const target = onShelf ?? openShelf(candidates, item, area) ?? openShelf([startPage(pages)], item, area);
    if (!target) continue;
    target.open.page.shapes.push(placeItem(item, { x: area.x + target.shelf.x, y: area.y + target.shelf.y }));
    target.shelf.x += item.slotWidth + PART_SPACING_MM;
  }
  return sortByTiles(pages.map((open) => open.page));
}

/**
 * Sidor med bitar av stora delar först, i delarnas och bitarnas ordning, så
 * att bit 2 kommer efter bit 1 fast den fick plats bredvid en tidigare del.
 */
function sortByTiles(pages: PartsPage[]): PartsPage[] {
  const firstTileKey = (page: PartsPage) =>
    Math.min(...page.shapes.map((shape) => (shape.tile ? shape.group.number * TILE_KEY_SPAN + shape.tile.index : Infinity)));
  return pages.map((page) => ({ page, key: firstTileKey(page) })).sort((a, b) => (a.key === b.key ? 0 : a.key < b.key ? -1 : 1)).map(({ page }) => page);
}

/** Sidfoten rymmer bara en bit utan etikett. */
function canTakeItem(open: OpenPage, item: ShelfItem): boolean {
  return item.hasLabel || !open.page.shapes.some((shape) => shape.tile && !shape.labelAt);
}

function openShelf(candidates: OpenPage[], item: ShelfItem, area: Rect): { open: OpenPage; shelf: Shelf } | undefined {
  for (const open of candidates) {
    const last = open.shelves.at(-1);
    const y = last ? last.y + last.height + PART_SPACING_MM : 0;
    if (last && y + itemHeight(item) > area.height) continue;
    const shelf = { y, height: itemHeight(item), x: 0 };
    open.shelves.push(shelf);
    return { open, shelf };
  }
  return undefined;
}

function startPage(pages: OpenPage[]): OpenPage {
  const open = { page: { shapes: [] }, shelves: [] };
  pages.push(open);
  return open;
}

function itemHeight(item: ShelfItem): Mm {
  return item.height + (item.hasLabel ? LABEL_BLOCK_MM : 0);
}

function placeItem(item: ShelfItem, origin: Vec2): PlacedShape {
  const labelAt = item.hasLabel ? origin : undefined;
  const contentAt = { x: origin.x, y: origin.y + (item.hasLabel ? LABEL_BLOCK_MM : 0) };
  if (!item.tile) return placePiece(item.piece, contentAt, labelAt);
  const { position, window } = item.tile;
  const clip = { x: contentAt.x, y: contentAt.y, width: window.width, height: window.height };
  const tile: TileInfo = { index: position.index, total: position.total, column: position.column, row: position.row, joinLines: listJoinLines(position, clip), clip };
  return { ...placePiece(item.piece, { x: contentAt.x - window.x, y: contentAt.y - window.y }, labelAt), tile };
}

function placePiece(piece: Piece, offset: Vec2, labelAt?: Vec2): PlacedShape {
  return {
    group: piece.group,
    outline: translatePolygon(piece.outline, offset),
    holes: piece.holes.map((hole) => translatePolygon(hole, offset)),
    isRotated: piece.isRotated,
    labelAt,
  };
}
