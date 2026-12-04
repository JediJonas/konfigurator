import type { Mm } from '../geometry/vector';
import { boundsHeight, boundsOf, boundsWidth } from '../geometry/polygon';
import type { PartGroup } from '../layout/partGroups';
import type { PaperFormat } from '../layout/paper';
import { PAGE_FOOTER_MM, PAGE_MARGIN_MM } from '../layout/paper';
import { coreStrings } from '../text/strings.sv';
import type { NameGroup, PageNumbering } from './drawingSvg';
import { renderFooter } from './pageFurniture';
import { escapeXml, SMALL_TEXT_SIZE_MM, svgDocument, text } from './svgElements';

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
const TABLE_COLUMNS_MM = [0, 12, 70, 90] as const;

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
  return [renderImageSvg(content, content.overviewImage, paper, { pageNumber: 1, pageCount }), renderSummarySvg(content, paper, { pageNumber: 2, pageCount }, { nameGroup, isAfterImage: true })];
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
function renderSummarySvg(content: OverviewContent, paper: PaperFormat, numbering: PageNumbering, { nameGroup, isAfterImage }: { nameGroup: NameGroup; isAfterImage: boolean }): string {
  const left = PAGE_MARGIN_MM;
  const parts: string[] = [];
  let y = isAfterImage ? PAGE_MARGIN_MM : renderHeading(content, parts);

  y += LINE_HEIGHT_MM;
  parts.push(text({ x: left, y }, coreStrings.partListTitle, { size: 5, isBold: true }));
  y += LINE_HEIGHT_MM + 1;
  parts.push(renderTableRow(left, y, [...coreStrings.partListHeaders], true));
  for (const group of content.groups) {
    y += LINE_HEIGHT_MM;
    const bounds = boundsOf(group.outline);
    const name = nameGroup(group) + coreStrings.mirroredNote(group.mirroredCount);
    const row = [String(group.number), name, String(group.count), coreStrings.dimensions(boundsWidth(bounds), boundsHeight(bounds))];
    parts.push(renderTableRow(left, y, row, false));
  }

  y += LINE_HEIGHT_MM + SECTION_GAP_MM;
  parts.push(text({ x: left, y }, coreStrings.buildOrderTitle, { size: 5, isBold: true }));
  content.buildSteps.forEach((step, index) => {
    y += LINE_HEIGHT_MM;
    const numbers = content.groups.filter((group) => group.buildStep === step.step).map((group) => group.number);
    parts.push(text({ x: left, y }, `${index + 1}. ${step.label} (del ${numbers.join(', ')})`));
  });

  for (const note of content.notes) {
    y += LINE_HEIGHT_MM;
    parts.push(text({ x: left, y }, note, { size: SMALL_TEXT_SIZE_MM }));
  }
  parts.push(text({ x: left, y: y + LINE_HEIGHT_MM }, coreStrings.totalParts(totalCount(content.groups)), { size: SMALL_TEXT_SIZE_MM }));
  parts.push(renderFooter(paper, numbering.pageNumber, numbering.pageCount));
  return svgDocument(paper.width, paper.height, parts.join(''));
}

function renderTableRow(left: Mm, y: Mm, cells: string[], isHeader: boolean): string {
  return cells.map((cell, index) => text({ x: left + (TABLE_COLUMNS_MM[index] ?? 0), y }, cell, { isBold: isHeader })).join('');
}

function totalCount(groups: PartGroup[]): number {
  return groups.reduce((sum, group) => sum + group.count, 0);
}
