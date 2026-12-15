import type { Design } from '../../core/model/design';
import type { DrawingRequest } from '../../core/export/drawingDocument';
import type { PaperFormat } from '../../core/layout/paper';
import type { Part } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { Material } from '../../core/model/domain';
import type { RecipePage } from '../../core/export/recipeSvg';
import { estimateRecipe, scaleIngredient } from '../../core/export/recipeEstimate';
import { coreStrings, formatDecimal } from '../../core/text/strings.sv';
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
    },
    recipe: input.isRecipeIncluded && material ? describeRecipe(material, input.parts) : undefined,
  };
}

/** Materialets recept med mängderna räknade för delarna, med marginal och i halva satser (ägarens önskan). */
export function describeRecipe(material: Material, parts: readonly Part[]): RecipePage | undefined {
  const recipe = material.recipe;
  if (!recipe) return undefined;
  const { grams, batches } = estimateRecipe(parts, recipe);
  return {
    title: translate(recipe.titleKey),
    estimate: translate('recipe.estimate').replace('{weight}', coreStrings.weight(grams)).replace('{batches}', coreStrings.batchCount(batches)),
    ingredients: recipe.ingredients.map(
      (ingredient) => `${formatDecimal(scaleIngredient(ingredient, batches))} ${translate(ingredient.unitKey)} ${translate(ingredient.nameKey)}`,
    ),
    steps: recipe.stepKeys.map(translate),
  };
}

/** Ritningens rubrik: domänens namn och husets namn när det har ett, t.ex. "Pepparkakshus · Norrgården" (ägarens önskan). */
export function composeDrawingTitle(domainName: string, houseName: string | undefined): string {
  const name = houseName?.trim();
  return name ? `${domainName} · ${name}` : domainName;
}
