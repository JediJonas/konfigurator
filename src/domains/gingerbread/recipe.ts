import type { Recipe, ScaledRecipe } from '../../core/model/recipe';

/** En sats av ägarens recept vägde 2086 g när degen var klar (ägarens vägning 2026-12-15). */
const DOUGH_BATCH_GRAMS = 2086;

/**
 * Ägarens hus "Ekön 2" (4 mm, 30 delar, 906 cm³ i delarna) tog 959 g deg,
 * 2086 g före och 1127 g kvar efteråt. Det ger cirka 1,06 g per cm³ av de
 * färdiga delarna, spillet inräknat.
 */
const DOUGH_GRAMS_PER_CUBIC_MM = 959 / 906_000;

/** Lite mer deg än det som går åt (ägarens önskan), innan satserna avrundas uppåt till halva. Ägarens hus "Ekön 2" (959 g) ska få en halv sats (1043 g), så marginalen är liten. */
const DOUGH_MARGIN_SHARE = 0.05;

/** Ägarens degrecept. Mängderna gäller en sats och räknas om efter husets delar. */
export const DOUGH_RECIPE: ScaledRecipe = {
  titleKey: 'recipe.title',
  ingredients: [
    { amount: 250, unitKey: 'unit.g', nameKey: 'ingredient.butter', isWeighed: true },
    { amount: 2, unitKey: 'unit.dl', nameKey: 'ingredient.syrup' },
    { amount: 4, unitKey: 'unit.dl', nameKey: 'ingredient.sugar' },
    { amount: 2, unitKey: 'unit.tbsp', nameKey: 'ingredient.cinnamon' },
    { amount: 1, unitKey: 'unit.tbsp', nameKey: 'ingredient.cardamom' },
    { amount: 1, unitKey: 'unit.tbsp', nameKey: 'ingredient.cloves' },
    { amount: 1, unitKey: 'unit.tsp', nameKey: 'ingredient.ginger' },
    { amount: 2, unitKey: 'unit.dl', nameKey: 'ingredient.water' },
    { amount: 1, unitKey: 'unit.tbsp', nameKey: 'ingredient.bakingSoda' },
    { amount: 13, unitKey: 'unit.dl', nameKey: 'ingredient.flour' },
  ],
  stepKeys: ['recipe.step.1', 'recipe.step.2', 'recipe.step.3', 'recipe.step.4', 'recipe.step.5', 'recipe.step.6'],
  batchGrams: DOUGH_BATCH_GRAMS,
  gramsPerCubicMm: DOUGH_GRAMS_PER_CUBIC_MM,
  marginShare: DOUGH_MARGIN_SHARE,
};

/** Ägarens kristyrrecept. Det räcker till ett hus och räknas inte om. */
export const ICING_RECIPE: Recipe = {
  titleKey: 'icingRecipe.title',
  ingredients: [
    { amount: 4, unitKey: 'unit.dl', nameKey: 'ingredient.powderedSugar' },
    { amount: 1, nameKey: 'ingredient.eggWhite' },
    { amount: 2, unitKey: 'unit.krm', nameKey: 'ingredient.vinegar' },
  ],
  stepKeys: ['icingRecipe.step.1', 'icingRecipe.step.2'],
};
