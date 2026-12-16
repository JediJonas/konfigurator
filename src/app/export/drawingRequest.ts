import type { Design } from '../../core/model/design';
import type { DrawingRequest } from '../../core/export/drawingDocument';
import type { PaperFormat } from '../../core/layout/paper';
import type { Part } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { Material } from '../../core/model/domain';
import type { Ingredient, Recipe } from '../../core/model/recipe';
import type { RecipePage } from '../../core/export/recipeSvg';
import { estimateRecipe, scaleIngredient } from '../../core/export/recipeEstimate';
import { formatDecimal } from '../../core/text/strings.sv';
import { activeDomain, translate } from '../activeDomain';

interface DrawingInput {
  design: Design;
  parts: Part[];
  /** Objekten som delarna kommer från, så att ritningen namnger delarna som 3D-vyn. */
  placed: readonly PlacedInstance[];
  paper: PaperFormat;
  overviewImage?: { dataUrl: string; aspectRatio: number };
  /** Namnet huset är sparat under, om det har ett. */
  houseName?: string;
  /** Ta med materialets recept, när materialet har något. */
  isRecipeIncluded?: boolean;
}

/** Samlar det som ritningen behöver från designen och domänens texter. */
export function createDrawingRequest(input: DrawingInput): DrawingRequest {
  const material = activeDomain.materials.find((candidate) => candidate.id === input.design.material.id);
  const steps = [...new Set(input.parts.map((part) => part.buildStep))].sort((a, b) => a - b);
  return {
    parts: input.parts,
    paper: input.paper,
    resolveLabel: translate,
    placed: input.placed,
    overview: {
      title: composeDrawingTitle(translate('domain.name'), input.houseName),
      materialLabel: material ? translate(material.labelKey) : input.design.material.id,
      thickness: input.design.material.thickness,
      buildSteps: steps.map((step) => ({ step, label: translate(`buildStep.${step}`) })),
      notes: [translate('drawing.note.joints')],
      overviewImage: input.overviewImage,
      recipes: input.isRecipeIncluded ? listRecipes(material, input.parts) : undefined,
    },
  };
}

/** Recepten i ritningen: materialets först och sedan randens, t.ex. degen och kristyren (ägarens önskan). */
export function listRecipes(material: Material | undefined, parts: readonly Part[]): RecipePage[] {
  const materialRecipe = material ? describeRecipe(material, parts) : undefined;
  const edgeBeadRecipe = activeDomain.edgeBead?.recipe;
  return [...(materialRecipe ? [materialRecipe] : []), ...(edgeBeadRecipe ? [describeFixedRecipe(edgeBeadRecipe)] : [])];
}

/** Materialets recept med mängderna räknade för delarna, med marginal och i halva satser (ägarens önskan). */
export function describeRecipe(material: Material, parts: readonly Part[]): RecipePage | undefined {
  const recipe = material.recipe;
  if (!recipe) return undefined;
  const { batches } = estimateRecipe(parts, recipe);
  return describeWithAmounts(recipe, (ingredient) => scaleIngredient(ingredient, batches));
}

/** Ett recept som det står, utan att räknas om, t.ex. kristyren. */
export function describeFixedRecipe(recipe: Recipe): RecipePage {
  return describeWithAmounts(recipe, (ingredient) => ingredient.amount);
}

function describeWithAmounts(recipe: Recipe, amountOf: (ingredient: Ingredient) => number): RecipePage {
  return {
    title: translate(recipe.titleKey),
    ingredients: recipe.ingredients.map((ingredient) =>
      [formatDecimal(amountOf(ingredient)), ingredient.unitKey ? translate(ingredient.unitKey) : undefined, translate(ingredient.nameKey)]
        .filter(Boolean)
        .join(' '),
    ),
    steps: recipe.stepKeys.map(translate),
  };
}

/** Ritningens rubrik: domänens namn och husets namn när det har ett, t.ex. "Pepparkakshus · Norrgården" (ägarens önskan). */
export function composeDrawingTitle(domainName: string, houseName: string | undefined): string {
  const name = houseName?.trim();
  return name ? `${domainName} · ${name}` : domainName;
}
