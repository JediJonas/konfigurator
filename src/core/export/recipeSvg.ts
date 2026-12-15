import type { PaperFormat } from '../layout/paper';
import { PAGE_MARGIN_MM } from '../layout/paper';
import { coreStrings } from '../text/strings.sv';
import type { PageNumbering } from './drawingSvg';
import { renderFooter } from './pageFurniture';
import { svgDocument, text, TEXT_SIZE_MM, wrapText } from './svgElements';

/** Receptet som det står på sin sida, med mängderna redan räknade för det som byggs. */
export interface RecipePage {
  title: string;
  /** Hur mycket som går åt och hur många satser, t.ex. "Huset tar cirka 960 g … Gör 1 sats …". */
  estimate: string;
  /** En rad per ingrediens, t.ex. "250 g smör". */
  ingredients: string[];
  /** Stegen i ordning, utan nummer. */
  steps: string[];
}

const LINE_HEIGHT_MM = 5.5;
const SECTION_GAP_MM = 6;
const HEADING_GAP_MM = 2.5;
const TITLE_SIZE_MM = 7;
const HEADING_SIZE_MM = 5;

/** Receptet på en egen sida sist i ritningen, så att det går att skriva ut för sig. */
export function renderRecipeSvg(recipe: RecipePage, paper: PaperFormat, numbering: PageNumbering): string {
  const left = PAGE_MARGIN_MM;
  const width = paper.width - 2 * PAGE_MARGIN_MM;
  const parts: string[] = [];
  let y = PAGE_MARGIN_MM + 6;
  parts.push(text({ x: left, y }, recipe.title, { size: TITLE_SIZE_MM, isBold: true }));
  y += SECTION_GAP_MM;

  const writeWrapped = (content: string) => {
    for (const line of wrapText(content, width, TEXT_SIZE_MM)) {
      y += LINE_HEIGHT_MM;
      parts.push(text({ x: left, y }, line));
    }
  };
  writeWrapped(recipe.estimate);

  const writeHeading = (heading: string) => {
    y += LINE_HEIGHT_MM + SECTION_GAP_MM;
    parts.push(text({ x: left, y }, heading, { size: HEADING_SIZE_MM, isBold: true }));
    y += HEADING_GAP_MM;
  };
  writeHeading(coreStrings.ingredientsTitle);
  recipe.ingredients.forEach(writeWrapped);
  writeHeading(coreStrings.stepsTitle);
  recipe.steps.forEach((step, index) => writeWrapped(`${index + 1}. ${step}`));

  parts.push(renderFooter(paper, numbering.pageNumber, numbering.pageCount));
  return svgDocument(paper.width, paper.height, parts.join(''));
}
