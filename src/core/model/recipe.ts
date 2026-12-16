/** En ingrediens i ett recept: mängden i en sats, enheten och namnet som nycklar i domänens texter. */
export interface Ingredient {
  amount: number;
  /** Nyckel för enheten, t.ex. gram eller deciliter. Saknas när det räknas i styck, t.ex. en äggvita. */
  unitKey?: string;
  nameKey: string;
  /** Sant när mängden vägs i gram, så att den avrundas till hela 5 g i stället för halva mått. */
  isWeighed?: boolean;
}

/** Ett recept med rubrik, ingredienser och steg, som nycklar i domänens texter. */
export interface Recipe {
  titleKey: string;
  ingredients: readonly Ingredient[];
  /** Stegen i ordning, som nycklar i domänens texter. */
  stepKeys: readonly string[];
}

/**
 * Receptet för ett material. Mängden som går åt räknas från delarnas volym,
 * med en täthet som är vägd på ett riktigt bygge och därför tar med spillet.
 */
export interface ScaledRecipe extends Recipe {
  /** Vad en sats väger, gram. */
  batchGrams: number;
  /** Gram material som går åt per kubikmillimeter av de färdiga delarna, spillet inräknat. */
  gramsPerCubicMm: number;
  /** Marginal som läggs på innan satserna räknas, t.ex. 0,15 för 15 % mer. */
  marginShare: number;
}
