import { describe, expect, it } from 'vitest';
import { identityMatrix } from '../../src/core/geometry/matrix';
import { vec2 } from '../../src/core/geometry/vector';
import type { Part } from '../../src/core/model/part';
import type { ScaledRecipe } from '../../src/core/model/recipe';
import { estimateRecipe, measurePartsVolume, scaleIngredient } from '../../src/core/export/recipeEstimate';
import { buildDrawingPages } from '../../src/core/export/drawingDocument';
import { PAPER_FORMATS } from '../../src/core/layout/paper';

function square(size: number, holes: number[] = []): Part {
  const rectangle = (side: number) => [vec2(0, 0), vec2(side, 0), vec2(side, side), vec2(0, side)];
  return {
    id: `p${size}`,
    sourceInstanceId: 'X',
    labelKey: 'part.test',
    outline: rectangle(size),
    holes: holes.map(rectangle),
    thickness: 4,
    transform: identityMatrix(),
    buildStep: 1,
  };
}

/** En sats väger 1000 g och 1 g går åt per 1000 mm³, utan marginal om inget annat sägs. */
const recipe: ScaledRecipe = {
  titleKey: 'recipe.title',
  ingredients: [],
  stepKeys: [],
  batchGrams: 1000,
  gramsPerCubicMm: 0.001,
  marginShare: 0,
};

describe('materialåtgång', () => {
  it('räknar delarnas volym utan hålen', () => {
    expect(measurePartsVolume([square(100, [10])])).toBe((100 * 100 - 10 * 10) * 4);
  });

  it('avrundar satserna uppåt till halva', () => {
    // 250 × 250 × 4 mm = 250 000 mm³ = 250 g.
    expect(estimateRecipe([square(250)], recipe)).toEqual({ grams: 250, batches: 0.5 });
    // 750 g blir en hel sats, 1250 g en och en halv.
    expect(estimateRecipe([square(250), square(250), square(250)], recipe).batches).toBe(1);
    expect(estimateRecipe([square(500), square(250)], recipe).batches).toBe(1.5);
  });

  it('lägger på marginalen innan satserna avrundas', () => {
    // 490 g ryms i en halv sats, men inte med 15 % marginal.
    const parts = [square(350)];
    expect(estimateRecipe(parts, recipe).batches).toBe(0.5);
    expect(estimateRecipe(parts, { ...recipe, marginShare: 0.15 }).batches).toBe(1);
  });

  it('räknar om ingredienserna och avrundar så att de går att mäta och väga', () => {
    expect(scaleIngredient({ amount: 13, unitKey: 'dl', nameKey: 'x' }, 1.5)).toBe(19.5);
    expect(scaleIngredient({ amount: 1, unitKey: 'tsk', nameKey: 'x' }, 0.5)).toBe(0.5);
    expect(scaleIngredient({ amount: 250, unitKey: 'g', nameKey: 'x', isWeighed: true }, 0.5)).toBe(125);
    expect(scaleIngredient({ amount: 250, unitKey: 'g', nameKey: 'x', isWeighed: true }, 1.5)).toBe(375);
  });
});

describe('receptet i ritningen', () => {
  const request = {
    parts: [square(100)],
    paper: PAPER_FORMATS.A4,
    resolveLabel: (key: string) => key,
    overview: { title: 'Hus', materialLabel: 'M', thickness: 4, buildSteps: [], notes: [] },
  };
  const page = { title: 'Recept', ingredients: ['250 g smör'], steps: ['Smält smöret.'] };

  it('står under byggordningen på dellistans sida när det ryms', () => {
    const without = buildDrawingPages(request);
    const pages = buildDrawingPages({ ...request, overview: { ...request.overview, recipes: [page] } });
    expect(pages).toHaveLength(without.length);
    expect(pages[0]).toContain('250 g smör');
    expect(pages[0]).toContain('1. Smält smöret.');
  });

  it('ställer flera recept efter varandra', () => {
    const second = { title: 'Andra receptet', ingredients: ['4 dl florsocker'], steps: ['Rör.'] };
    const pages = buildDrawingPages({ ...request, overview: { ...request.overview, recipes: [page, second] } });
    expect(pages[0]).toContain('250 g smör');
    expect(pages[0]).toContain('4 dl florsocker');
    expect((pages[0] ?? '').indexOf('Recept<')).toBeLessThan((pages[0] ?? '').indexOf('Andra receptet'));
  });

  it('får en egen sida direkt efter dellistan när det inte ryms, och räknas med i sidnumren', () => {
    const longRecipe = { ...page, steps: Array.from({ length: 60 }, (_, index) => `Steg ${index + 1}.`) };
    const without = buildDrawingPages(request);
    const pages = buildDrawingPages({ ...request, overview: { ...request.overview, recipes: [longRecipe] } });
    expect(pages).toHaveLength(without.length + 1);
    expect(pages[0]).not.toContain('250 g smör');
    expect(pages[1]).toContain('250 g smör');
    expect(pages[1]).toContain(`Sida 2 av ${pages.length}`);
    expect(pages[pages.length - 1]).toContain(`Sida ${pages.length} av ${pages.length}`);
  });
});
