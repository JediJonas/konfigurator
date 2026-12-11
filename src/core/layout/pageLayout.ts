import type { Polygon } from '../geometry/polygon';
import { boundsHeight, boundsOf, boundsWidth, rotatePolygonQuarter, translatePolygon } from '../geometry/polygon';
import type { Mm, Vec2 } from '../geometry/vector';
import type { PartGroup } from './partGroups';
import type { PaperFormat, Rect } from './paper';
import { drawableArea } from './paper';
import type { Tile, TilePosition } from './partTiles';
import { countTilesAlong, cutIntoTiles, listJoinLines } from './partTiles';

export { TILE_OVERLAP_MM } from './partTiles';

/** Plats ovanför varje del för nummer, namn och antal, när namnet ryms på en rad. */
export const LABEL_BLOCK_MM = 12;
/**
 * Så bred plats etiketten får innan namnet bryts på flera rader, om delen är
 * smalare, så att en liten fönsterlucka inte tar en hel rad på sidan.
 */
export const MIN_LABEL_WRAP_WIDTH_MM = 60;
/** Luft mellan delar på samma sida. */
export const PART_SPACING_MM = 6;

/** En del (eller en bit av en del) placerad på en sida. Koordinater i mm med y nedåt. */
export interface PlacedShape {
  group: PartGroup;
  outline: Polygon;
  holes: Polygon[];
  isRotated: boolean;
  /** Var etiketten börjar. Saknas för en bit som fyller sidans höjd; den har etiketten i sidfoten. */
  labelAt?: Vec2;
  /** Bredden där etikettens namn bryts, samma som när etiketten mättes. */
  labelWrapWidth?: Mm;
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

export interface LabelSize {
  width: Mm;
  height: Mm;
}

type MeasuredLabel = LabelSize & { wrapWidth: Mm };

/** Hur stor en dels etikett blir, i mm, när namnet bryts vid `wrapWidth`; för en bit av en stor del med bitens nummer. */
export type MeasureLabel = (group: PartGroup, wrapWidth: Mm, tile?: TilePosition) => LabelSize;

/** Något som ställs på en hylla: en hel del eller en bit av en stor del. */
interface ShelfItem {
  piece: Piece;
  tile?: Tile;
  width: Mm;
  height: Mm;
  /** Etiketten ovanför; saknas för en bit som fyller sidans höjd, som har den i sidfoten i stället. */
  label?: MeasuredLabel;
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
export function layoutPartPages(
  groups: readonly PartGroup[],
  paper: PaperFormat,
  measureLabel: MeasureLabel = () => ({ width: 0, height: LABEL_BLOCK_MM }),
): PartsPage[] {
  const area = drawableArea(paper);
  const labelFor = (piece: Piece, width: Mm, tile?: TilePosition): MeasuredLabel => {
    const wrapWidth = Math.min(area.width, Math.max(width, MIN_LABEL_WRAP_WIDTH_MM));
    return { ...measureLabel(piece.group, wrapWidth, tile), wrapWidth };
  };
  const toItem = (item: Omit<ShelfItem, 'slotWidth'>): ShelfItem => ({
    ...item,
    slotWidth: item.label ? Math.min(area.width, Math.max(item.width, item.label.width)) : item.width,
  });
  const items = [...groups]
    .sort((a, b) => a.number - b.number)
    .map((group) => orientPiece(group, area))
    .flatMap((piece) => {
      const label = labelFor(piece, piece.width);
      if (piece.width <= area.width && piece.height + label.height <= area.height) return [toItem({ piece, width: piece.width, height: piece.height, label })];
      return cutIntoTiles(piece, area).map((tile) => {
        const { width, height } = tile.window;
        const tileLabel = labelFor(piece, width, tile.position);
        return toItem({ piece, tile, width, height, label: height + tileLabel.height <= area.height ? tileLabel : undefined });
      });
    });
  return packOnShelves(items, area);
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

/**
 * Hyllpackning i delarnas ordning (ägarens önskan: en logisk ordning är
 * viktigare än färre sidor): varje del, eller bit av en stor del, läggs efter
 * den förra på samma hylla om den ryms där, annars på en ny hylla under, och
 * annars på en ny sida. Så kan en liten del följa en låg bit av en stor del på
 * samma sida, men en senare del hamnar aldrig före en tidigare.
 */
function packOnShelves(items: ShelfItem[], area: Rect): PartsPage[] {
  const pages: PartsPage[] = [];
  let page: PartsPage = { shapes: [] };
  let shelf = { y: 0, height: 0, x: 0 };
  const startPage = () => {
    pages.push(page);
    page = { shapes: [] };
    shelf = { y: 0, height: 0, x: 0 };
  };
  for (const item of items) {
    const height = itemHeight(item);
    if (shelf.x > 0 && shelf.x + item.slotWidth > area.width) shelf = { y: shelf.y + shelf.height + PART_SPACING_MM, height: 0, x: 0 };
    if (page.shapes.length > 0 && (shelf.y + height > area.height || !canTakeItem(page, item))) startPage();
    page.shapes.push(placeItem(item, { x: area.x + shelf.x, y: area.y + shelf.y }));
    shelf = { ...shelf, x: shelf.x + item.slotWidth + PART_SPACING_MM, height: Math.max(shelf.height, height) };
  }
  if (page.shapes.length > 0) pages.push(page);
  return pages;
}

/** Sidfoten rymmer bara en bit utan etikett. */
function canTakeItem(page: PartsPage, item: ShelfItem): boolean {
  return item.label !== undefined || !page.shapes.some((shape) => shape.tile && !shape.labelAt);
}

function itemHeight(item: ShelfItem): Mm {
  return item.height + (item.label?.height ?? 0);
}

function placeItem(item: ShelfItem, origin: Vec2): PlacedShape {
  const labelAt = item.label ? origin : undefined;
  const contentAt = { x: origin.x, y: origin.y + (item.label?.height ?? 0) };
  const labelWrapWidth = item.label?.wrapWidth;
  if (!item.tile) return { ...placePiece(item.piece, contentAt, labelAt), labelWrapWidth };
  const { position, window } = item.tile;
  const clip = { x: contentAt.x, y: contentAt.y, width: window.width, height: window.height };
  const tile: TileInfo = {
    index: position.index,
    total: position.total,
    column: position.column,
    row: position.row,
    joinLines: listJoinLines(position, clip),
    clip,
  };
  return { ...placePiece(item.piece, { x: contentAt.x - window.x, y: contentAt.y - window.y }, labelAt), labelWrapWidth, tile };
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
