import { describe, expect, it } from 'vitest';
import { readHouseLink } from '../../src/app/storage/houseLink';
import { createDrawingRequest, describeFixedRecipe, describeRecipe } from '../../src/app/export/drawingRequest';
import { readIncludeRecipe, rememberIncludeRecipe } from '../../src/app/state/viewSettings';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { estimateRecipe } from '../../src/core/export/recipeEstimate';
import { PAPER_FORMATS } from '../../src/core/layout/paper';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { GINGERBREAD_DOUGH } from '../../src/domains/gingerbread/materials';
import { DOUGH_RECIPE, ICING_RECIPE } from '../../src/domains/gingerbread/recipe';
import { simpleHousePreset } from '../../src/domains/gingerbread/presets/simpleHouse';
import { createMemoryStorage } from './memoryStorage';

/** Ägarens hus "Ekön 2", som tog 959 g deg (2086 g före, 1127 g kvar). */
const WEIGHED_HOUSE_HASH =
  '#hus=1.xZXdbpswFIBfZTrXh8kGHFIuqzSqtItN6tReRLkg4AAqtSuHJqqmvtZeYC82mRhjIMlaVGnJDT_xd358_GXlY4iQb75m8iUvAENcwXOV1Byap-aS2O9qBXf0-G7H07qUAvAXHMqsLiD2fYKQ8efmOiIIh6SqbnmZFzXEEXtDyJV8ERm4sPib4WVSPXGlcTzZ80W5qxORcohDDToGmA-YIUNQUm5_lHVaQEzNLcSwK3gGb8dbTzW_Ro_2w8ZLE_lQikwenEI0qDAxfIawK7uYlOg6kk3Fva2SooY1Wp7_GTz0iYMMPgXp-WS9NtRx1e5azWq3U2N2Zca9im9rQErbxMaFvhPhzSziXGF6hvq0FtFtY8sIpzK6NNjkNOaWMftIN_r7wiwkmtpSSixjfmFYThdzZESsJVxNGrdRXUGb0r0Ztj1XicgSh3jFrCsCNlSFPccNFXqnPCDYGOL7nqsiEblOwITvP1JJWZUit0XrdaJW2ioPppeDPtjJWlgnSeUOhdOF2WCtbSElE3chtPtIz4lJ19AmwMi_Tr0drmvD2yRVKsWrm9PcUTZD2FZSqt4-DJt42n53rcXTonwS_HWscdqb4S6oU1EDb4xtRpu1Tf3ZSku_fbBd6UeISP-QnCQt6TRJj5rbWYhOc_RYBg7ynNk-igw65DnTXUYyi9wk6aPz57SkI-1NAnqWeO__P1eMxHBp8k3i9rwu_PfZYrhafxBuHv_8Fl98wJUX0hlS6qMXRAQ9ivMQPbpe_wU';
const WEIGHED_GRAMS = 959;

describe('degreceptet', () => {
  it('ger samma degmängd som ägaren vägde för huset, och en halv sats, som räckte', async () => {
    const house = await readHouseLink(WEIGHED_HOUSE_HASH, gingerbreadDomain);
    expect(house).toBeDefined();
    const { parts } = evaluateDesign(house!.design, gingerbreadDomain, (key) => key);
    const estimate = estimateRecipe(parts, DOUGH_RECIPE);
    expect(Math.abs(estimate.grams - WEIGHED_GRAMS)).toBeLessThan(5);
    expect(estimate.batches).toBe(0.5);
    const page = describeRecipe(GINGERBREAD_DOUGH, parts);
    expect(page?.ingredients.slice(0, 2)).toEqual(['125 g smör', '1 dl ljus sirap']);
  });

  it('skriver ut ingredienserna för antalet satser', () => {
    const parts = evaluateDesign(simpleHousePreset.create(), gingerbreadDomain, (key) => key).parts;
    const page = describeRecipe(GINGERBREAD_DOUGH, parts);
    expect(page?.title).toBe('Degrecept');
    expect(page?.ingredients[0]).toMatch(/^\d+ g smör$/);
    expect(page?.ingredients).toContain(`${String(13 * estimateRecipe(parts, DOUGH_RECIPE).batches).replace('.', ',')} dl vetemjöl`);
    expect(page?.steps).toHaveLength(6);
  });

  it('kommer bara med i ritningen när det är ikryssat', () => {
    const design = simpleHousePreset.create();
    const parts = evaluateDesign(design, gingerbreadDomain, (key) => key).parts;
    const input = { design, parts, placed: [], paper: PAPER_FORMATS.A4 };
    expect(createDrawingRequest(input).overview.recipes).toBeUndefined();
    expect(createDrawingRequest({ ...input, isRecipeIncluded: true }).overview.recipes?.map((recipe) => recipe.title)).toEqual(['Degrecept', 'Kristyrrecept']);
  });

  it('tar med kristyrreceptet som det är, utan att räkna om det', () => {
    const icing = describeFixedRecipe(ICING_RECIPE);
    expect(icing.ingredients).toEqual(['4 dl florsocker', '1 äggvita', '2 krm ättiksprit 12 %']);
    expect(icing.steps).toHaveLength(2);
  });

  it('är på från början och kommer ihåg valet, även när det är av', () => {
    const storage = createMemoryStorage();
    expect(readIncludeRecipe(storage)).toBe(true);
    rememberIncludeRecipe(storage, false);
    expect(readIncludeRecipe(storage)).toBe(false);
    rememberIncludeRecipe(storage, true);
    expect(readIncludeRecipe(storage)).toBe(true);
    expect(readIncludeRecipe(undefined)).toBe(true);
  });
});
