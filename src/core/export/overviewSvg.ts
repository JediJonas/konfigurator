import type { Mm } from '../geometry/vector';
import { boundsHeight, boundsOf, boundsWidth } from '../geometry/polygon';
import type { PartGroup } from '../layout/partGroups';
import type { PaperFormat } from '../layout/paper';
import { PAGE_FOOTER_MM, PAGE_MARGIN_MM } from '../layout/paper';
import { coreStrings } from '../text/strings.sv';
import type { NameGroup, PageNumbering } from './drawingSvg';
import { renderFooter } from './pageFurniture';
import { escapeXml, SMALL_TEXT_SIZE_MM, svgDocument, text, TEXT_SIZE_MM, wrapText } from './svgElements';
import { layoutTable, renderTableRow } from './summaryTable';

export interface OverviewContent {
  title: string;
  groups: PartGroup[];
  materialLabel: string;
  thickness: Mm;
  /** Byggsteg i ordning, med texten för steget. */
  buildSteps: { step: number; label: string }[];
  /** Domänens råd, t.ex. hur fogarna görs. */
  notes: string[];
  /** Bild av modellen som data-URL (PNG). Saknas i tester och när bilden inte gick att ta. */
  overviewImage?: { dataUrl: string; aspectRatio: number };
}

const LINE_HEIGHT_MM = 5.5;
const SECTION_GAP_MM = 6;
/** Luft runt bilden av huset innanför sidans marginaler (ägarens önskan). */
const IMAGE_INSET_MM = 20;
/** Luft under rubrikerna Delar och Byggordning (ägarens önskan). */
const HEADING_GAP_MM = 2.5;
/** Rader i råden, som har mindre text. */
const SMALL_LINE_HEIGHT_MM = 4.5;

/** Antal sidor översikten tar: bilden på en egen sida när den finns, sedan dellistan och byggordningen. */
export function countOverviewPages(content: Pick<OverviewContent, 'overviewImage'>): number {
  return content.overviewImage ? 2 : 1;
}

/**
 * Översikten först i ritningen. Finns bilden av huset fyller den hela första
 * sidan (ägarens önskan) och dellistan och byggordningen står på sidan efter.
 */
export function renderOverviewPages(content: OverviewContent, paper: PaperFormat, pageCount: number, nameGroup: NameGroup): string[] {
  if (!content.overviewImage) return [renderSummarySvg(content, paper, { pageNumber: 1, pageCount }, { nameGroup, isAfterImage: false })];
  return [
    renderImageSvg(content, content.overviewImage, paper, { pageNumber: 1, pageCount }),
    renderSummarySvg(content, paper, { pageNumber: 2, pageCount }, { nameGroup, isAfterImage: true }),
  ];
}

/** Rubriken överst på översiktens sidor. Ger var nästa rad börjar. */
function renderHeading(content: OverviewContent, parts: string[]): Mm {
  const left = PAGE_MARGIN_MM;
  parts.push(text({ x: left, y: PAGE_MARGIN_MM + 6 }, content.title, { size: 7, isBold: true }));
  const y = PAGE_MARGIN_MM + 13;
  parts.push(text({ x: left, y }, coreStrings.overviewTitle + ' · ' + coreStrings.materialLine(content.materialLabel, content.thickness)));
  return y + SECTION_GAP_MM;
}

/** Bilden av huset så stor som sidan rymmer under rubriken, med luft runt om, mitt på sidan. */
function renderImageSvg(content: OverviewContent, image: NonNullable<OverviewContent['overviewImage']>, paper: PaperFormat, numbering: PageNumbering): string {
  const parts: string[] = [];
  const top = renderHeading(content, parts);
  const areaLeft = PAGE_MARGIN_MM + IMAGE_INSET_MM;
  const areaTop = top + IMAGE_INSET_MM;
  const areaWidth = paper.width - 2 * areaLeft;
  const areaHeight = paper.height - PAGE_MARGIN_MM - PAGE_FOOTER_MM - IMAGE_INSET_MM - areaTop;
  const width = Math.min(areaWidth, areaHeight * image.aspectRatio);
  const height = width / image.aspectRatio;
  const x = areaLeft + (areaWidth - width) / 2;
  const y = areaTop + (areaHeight - height) / 2;
  parts.push(`<image x="${x}" y="${y}" width="${width}" height="${height}" href="${escapeXml(image.dataUrl)}"/>`);
  parts.push(renderFooter(paper, numbering.pageNumber, numbering.pageCount));
  return svgDocument(paper.width, paper.height, parts.join(''));
}

/** Dellistan, byggordningen och domänens råd. Rubriken står bara här när bilden saknas. */
function renderSummarySvg(
  content: OverviewContent,
  paper: PaperFormat,
  numbering: PageNumbering,
  { nameGroup, isAfterImage }: { nameGroup: NameGroup; isAfterImage: boolean },
): string {
  const left = PAGE_MARGIN_MM;
  const parts: string[] = [];
  let y = isAfterImage ? PAGE_MARGIN_MM : renderHeading(content, parts);

  const width = paper.width - 2 * PAGE_MARGIN_MM;

  y += LINE_HEIGHT_MM;
  parts.push(text({ x: left, y }, coreStrings.partListTitle, { size: 5, isBold: true }));
  y += LINE_HEIGHT_MM + HEADING_GAP_MM;
  const rows = content.groups.map((group) => {
    const bounds = boundsOf(group.outline);
    const name = nameGroup(group) + coreStrings.mirroredNote(group.mirroredCount);
    return [String(group.number), name, String(group.count), coreStrings.dimensions(boundsWidth(bounds), boundsHeight(bounds))];
  });
  const table = layoutTable(coreStrings.partListHeaders, rows, width);
  parts.push(renderTableRow(table, { x: left, y, lineHeight: LINE_HEIGHT_MM }, coreStrings.partListHeaders, true).svg);
  for (const row of rows) {
    y += LINE_HEIGHT_MM;
    const rendered = renderTableRow(table, { x: left, y, lineHeight: LINE_HEIGHT_MM }, row, false);
    parts.push(rendered.svg);
    y += (rendered.lineCount - 1) * LINE_HEIGHT_MM;
  }

  y += LINE_HEIGHT_MM + SECTION_GAP_MM;
  parts.push(text({ x: left, y }, coreStrings.buildOrderTitle, { size: 5, isBold: true }));
  y += HEADING_GAP_MM;
  content.buildSteps.forEach((step, index) => {
    const numbers = content.groups.filter((group) => group.buildStep === step.step).map((group) => group.number);
    for (const line of wrapText(`${index + 1}. ${step.label} (del ${numbers.join(', ')})`, width, TEXT_SIZE_MM)) {
      y += LINE_HEIGHT_MM;
      parts.push(text({ x: left, y }, line));
    }
  });

  // Råden står en bit under byggordningen och bryts inom sidans marginaler (ägarens önskan).
  y += SECTION_GAP_MM - SMALL_LINE_HEIGHT_MM;
  for (const note of content.notes) {
    y += SMALL_LINE_HEIGHT_MM;
    wrapText(note, width, SMALL_TEXT_SIZE_MM).forEach((line, index) => {
      if (index > 0) y += SMALL_LINE_HEIGHT_MM;
      parts.push(text({ x: left, y: y + LINE_HEIGHT_MM }, line, { size: SMALL_TEXT_SIZE_MM }));
    });
  }
  parts.push(text({ x: left, y: y + 2 * LINE_HEIGHT_MM }, coreStrings.totalParts(totalCount(content.groups)), { size: SMALL_TEXT_SIZE_MM }));
  parts.push(renderFooter(paper, numbering.pageNumber, numbering.pageCount));
  return svgDocument(paper.width, paper.height, parts.join(''));
}

function totalCount(groups: PartGroup[]): number {
  return groups.reduce((sum, group) => sum + group.count, 0);
}
