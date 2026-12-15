import type { Part } from '../model/part';
import type { Ingredient, Recipe } from '../model/recipe';
import { signedArea } from '../geometry/polygon';

/** Satserna räknas i halvor, så att mängderna går att mäta upp. */
const BATCH_STEP = 0.5;
/** Det som vägs avrundas till hela 5 g. */
const WEIGHED_STEP_G = 5;
/** Mått som dl och msk avrundas till halva. */
const MEASURED_STEP = 0.5;

/** Delarnas volym i kubikmillimeter: konturen utan hålen, gånger tjockleken. */
export function measurePartsVolume(parts: readonly Part[]): number {
  return parts.reduce((sum, part) => {
    const area = Math.abs(signedArea(part.outline)) - part.holes.reduce((holes, hole) => holes + Math.abs(signedArea(hole)), 0);
    return sum + Math.max(0, area) * part.thickness;
  }, 0);
}

export interface RecipeEstimate {
  /** Hur mycket som går åt, spillet inräknat, gram. */
  grams: number;
  /** Antal satser med marginalen, uppåt till närmaste halva. */
  batches: number;
}

/** Hur mycket som går åt till delarna och hur många satser av receptet det blir med marginalen. */
export function estimateRecipe(parts: readonly Part[], recipe: Recipe): RecipeEstimate {
  const grams = measurePartsVolume(parts) * recipe.gramsPerCubicMm;
  const neededBatches = (grams * (1 + recipe.marginShare)) / recipe.batchGrams;
  const batches = Math.max(BATCH_STEP, Math.ceil(neededBatches / BATCH_STEP) * BATCH_STEP);
  return { grams, batches };
}

/** Ingrediensens mängd för så många satser, avrundad så att den går att väga eller mäta. */
export function scaleIngredient(ingredient: Ingredient, batches: number): number {
  const step = ingredient.isWeighed ? WEIGHED_STEP_G : MEASURED_STEP;
  return Math.max(step, Math.round((ingredient.amount * batches) / step) * step);
}
