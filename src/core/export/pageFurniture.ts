import type { Mm } from '../geometry/vector';
import type { PaperFormat } from '../layout/paper';
import { PAGE_MARGIN_MM } from '../layout/paper';
import { coreStrings } from '../text/strings.sv';
import { line, SMALL_TEXT_SIZE_MM, text, wrapText } from './svgElements';

/** Kontrollinjalens längd, SPEC.md avsnitt 9. */
export const RULER_LENGTH_MM = 100;
const RULER_TICK_EVERY_MM = 10;
const RULER_TICK_MM = 3;
const RULER_LONG_TICK_MM = 5;
/** Luft mellan kontrollinjalen och texten bredvid den. */
const RULER_TEXT_GAP_MM = 10;
const NOTE_LINE_HEIGHT_MM = 3.5;
/** Linjalens text står så här långt under linjalen, på samma rad som sidnumret (ägarens önskan). */
const RULER_LABEL_DROP_MM = 3.5;

/**
 * Kontrollinjal och sidnummer längst ner på sidan (ingen utskriftstext, ägarens
 * val). Första sidan, framsidan, har ingen sidfot (ägarens önskan).
 */
export function renderFooter(paper: PaperFormat, pageNumber: number, pageCount: number, note?: string): string {
  if (pageNumber === 1) return '';
  const baseline = paper.height - PAGE_MARGIN_MM;
  const rulerY = baseline - RULER_LABEL_DROP_MM;
  const right = paper.width - PAGE_MARGIN_MM;
  return [
    renderRuler(PAGE_MARGIN_MM, rulerY),
    text({ x: right, y: baseline }, coreStrings.pageOf(pageNumber, pageCount), { size: SMALL_TEXT_SIZE_MM, anchor: 'end' }),
    note ? renderNote(note, { x: right, y: rulerY }, right - PAGE_MARGIN_MM - RULER_LENGTH_MM - RULER_TEXT_GAP_MM) : '',
  ].join('');
}

/** Texten till höger om linjalen, bruten uppåt så att den inte går in i linjalen. */
function renderNote(note: string, bottomRight: { x: Mm; y: Mm }, maxWidth: Mm): string {
  const lines = wrapText(note, maxWidth, SMALL_TEXT_SIZE_MM);
  return lines
    .map((noteLine, index) =>
      text({ x: bottomRight.x, y: bottomRight.y - (lines.length - 1 - index) * NOTE_LINE_HEIGHT_MM }, noteLine, { size: SMALL_TEXT_SIZE_MM, anchor: 'end' }),
    )
    .join('');
}

function renderRuler(x: Mm, y: Mm): string {
  const ticks: string[] = [line({ x, y }, { x: x + RULER_LENGTH_MM, y })];
  for (let offset = 0; offset <= RULER_LENGTH_MM; offset += RULER_TICK_EVERY_MM) {
    const isEnd = offset === 0 || offset === RULER_LENGTH_MM;
    const tick = isEnd ? RULER_LONG_TICK_MM : RULER_TICK_MM;
    ticks.push(line({ x: x + offset, y: y - tick }, { x: x + offset, y }));
  }
  ticks.push(text({ x: x + RULER_LENGTH_MM / 2, y: y + RULER_LABEL_DROP_MM }, coreStrings.rulerLabel, { size: SMALL_TEXT_SIZE_MM, anchor: 'middle' }));
  return ticks.join('');
}
