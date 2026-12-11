import type { Mm } from '../geometry/vector';
import { estimateTextWidth, TEXT_SIZE_MM, text, wrapText } from './svgElements';

/** Luft mellan tabellens kolumner, så att de aldrig går in i varandra. */
export const TABLE_COLUMN_GAP_MM = 8;

/** Kolumnen som bryts på flera rader när tabellen inte ryms, delens namn. */
const WRAPPED_COLUMN = 1;

export interface TableLayout {
  /** Varje kolumns vänsterkant, räknat från tabellens vänsterkant. */
  columnLefts: Mm[];
  /** Hur bred den brutna kolumnen får vara. */
  wrappedWidth: Mm;
}

/**
 * Kolumnerna så breda som deras längsta text plus luft (ägarens önskan: inga
 * kolumner ovanpå varandra). Ryms tabellen inte på sidans bredd får delens
 * namn det som blir kvar och bryts på flera rader.
 */
export function layoutTable(header: readonly string[], rows: readonly string[][], availableWidth: Mm): TableLayout {
  const widths = header.map((cell, column) =>
    Math.max(estimateTextWidth(cell, TEXT_SIZE_MM, true), ...rows.map((row) => estimateTextWidth(row[column] ?? '', TEXT_SIZE_MM))),
  );
  const gaps = TABLE_COLUMN_GAP_MM * (widths.length - 1);
  const othersWidth = widths.reduce((sum, width, column) => (column === WRAPPED_COLUMN ? sum : sum + width), 0);
  const wrappedWidth = Math.min(widths[WRAPPED_COLUMN] ?? 0, availableWidth - othersWidth - gaps);
  const columnLefts: Mm[] = [];
  let left = 0;
  widths.forEach((width, column) => {
    columnLefts.push(left);
    left += (column === WRAPPED_COLUMN ? wrappedWidth : width) + TABLE_COLUMN_GAP_MM;
  });
  return { columnLefts, wrappedWidth };
}

/** En rad i tabellen. Ger SVG:n och hur många textrader den tog. */
export function renderTableRow(
  layout: TableLayout,
  at: { x: Mm; y: Mm; lineHeight: Mm },
  cells: readonly string[],
  isHeader: boolean,
): { svg: string; lineCount: number } {
  let lineCount = 1;
  const svg = cells
    .map((cell, column) => {
      const lines = column === WRAPPED_COLUMN && !isHeader ? wrapText(cell, layout.wrappedWidth, TEXT_SIZE_MM) : [cell];
      lineCount = Math.max(lineCount, lines.length);
      const x = at.x + (layout.columnLefts[column] ?? 0);
      return lines.map((line, index) => text({ x, y: at.y + index * at.lineHeight }, line, { isBold: isHeader })).join('');
    })
    .join('');
  return { svg, lineCount };
}
