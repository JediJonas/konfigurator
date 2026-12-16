import type { Mm } from '../geometry/vector';
import { coreStrings } from '../text/strings.sv';
import { text, TEXT_SIZE_MM, wrapText } from './svgElements';

/**
 * Receptet som det står i ritningen, med mängderna redan räknade för det som
 * byggs. Ingen text om antalet satser, eftersom mängderna redan visar det (ägarens önskan).
 */
export interface RecipePage {
  title: string;
  /** En rad per ingrediens, t.ex. "250 g smör". */
  ingredients: string[];
  /** Stegen i ordning, utan nummer. */
  steps: string[];
}

const LINE_HEIGHT_MM = 5.5;
const SECTION_GAP_MM = 6;
const HEADING_GAP_MM = 2.5;
const TITLE_SIZE_MM = 5;
const HEADING_SIZE_MM = 4;

/** Receptet med rubrik, ingredienser och steg, från `top` och nedåt. Ger SVG:n och var den slutar. */
export function renderRecipeBlock(recipe: RecipePage, at: { left: Mm; top: Mm; width: Mm }): { svg: string; bottom: Mm } {
  const parts: string[] = [];
  let y = at.top + LINE_HEIGHT_MM;
  parts.push(text({ x: at.left, y }, recipe.title, { size: TITLE_SIZE_MM, isBold: true }));

  const writeWrapped = (content: string) => {
    for (const line of wrapText(content, at.width, TEXT_SIZE_MM)) {
      y += LINE_HEIGHT_MM;
      parts.push(text({ x: at.left, y }, line));
    }
  };
  const writeHeading = (heading: string, gapAbove: Mm) => {
    y += LINE_HEIGHT_MM + gapAbove;
    parts.push(text({ x: at.left, y }, heading, { size: HEADING_SIZE_MM, isBold: true }));
    y += HEADING_GAP_MM;
  };
  writeHeading(coreStrings.ingredientsTitle, HEADING_GAP_MM);
  recipe.ingredients.forEach(writeWrapped);
  writeHeading(coreStrings.stepsTitle, SECTION_GAP_MM);
  recipe.steps.forEach((step, index) => writeWrapped(`${index + 1}. ${step}`));
  return { svg: parts.join(''), bottom: y };
}

/** Luft mellan två recept, t.ex. materialets och randens. */
const RECIPE_GAP_MM = 10;

/** Recepten efter varandra, från `top` och nedåt. Ger SVG:n och var de slutar. */
export function renderRecipeBlocks(recipes: readonly RecipePage[], at: { left: Mm; top: Mm; width: Mm }): { svg: string; bottom: Mm } {
  let bottom = at.top - RECIPE_GAP_MM;
  const svg = recipes
    .map((recipe) => {
      const block = renderRecipeBlock(recipe, { ...at, top: bottom + RECIPE_GAP_MM });
      bottom = block.bottom;
      return block.svg;
    })
    .join('');
  return { svg, bottom: Math.max(at.top, bottom) };
}
