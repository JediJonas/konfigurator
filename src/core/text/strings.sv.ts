/** Kärnans egna texter. Domänens texter ligger i domänpaketet. */
export const coreStrings = {
  rulerLabel: 'Kontroll: 10 cm',
  pageOf: (page: number, total: number) => `Sida ${page} av ${total}`,
  cutCount: (count: number, mirroredCount = 0) =>
    `skär ${count} st` + (mirroredCount > 0 ? `, varav ${mirroredCount} spegelvänd${mirroredCount > 1 ? 'a' : ''}` : ''),
  mirroredNote: (mirroredCount: number) => (mirroredCount > 0 ? ` (varav ${mirroredCount} spegelvänd${mirroredCount > 1 ? 'a' : ''})` : ''),
  dimensions: (width: number, height: number) => `${Math.round(width)} × ${Math.round(height)} mm`,
  /** "a", "a och b", "a, b och c". */
  joinList: (items: readonly string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} och ${items[items.length - 1]}`),
  tileOf: (tile: number, total: number) => `bit ${tile} av ${total}`,
  tileHint: 'Lägg bitarna omlott så att de streckade linjerna och kryssen möts.',
  overviewTitle: 'Ritning i skala 1:1',
  partListTitle: 'Delar',
  partListHeaders: ['Nr', 'Del', 'Antal', 'Mått'] as const,
  buildOrderTitle: 'Byggordning',
  totalParts: (count: number) => `Totalt ${count} delar att skära ut.`,
  openingSplitsPart: 'Öppningen skulle dela väggen i flera bitar. Flytta den eller gör den mindre.',
  noSizeFits: 'Det finns ingen plats här, inte ens för den minsta storleken. Välj en annan plats eller gör ytan större.',
  cannotAttachHere: 'Det kan inte sitta här. Ta bort det och lägg till ett nytt på en annan plats.',
  ingredientsTitle: 'Ingredienser',
  stepsTitle: 'Gör så här',
  /** "en halv sats", "1 sats", "1,5 satser". */
  batchCount: (batches: number) => (batches === 0.5 ? 'en halv sats' : `${formatDecimal(batches)} ${batches === 1 ? 'sats' : 'satser'}`),
  /** Gram under ett kilo, annars kilo med en decimal: "850 g", "2,1 kg". */
  weight: (grams: number) => (grams < 1000 ? `${Math.round(grams / 10) * 10} g` : `${formatDecimal(grams / 1000)} kg`),
  materialLine: (material: string, thickness: number) => `Material: ${material}, ${formatMm(thickness)} mm tjockt`,
} as const;

/** Svenska decimaltecken, högst en decimal. */
export function formatDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toString().replace('.', ',');
}

/** Millimeter med svenska decimaltecken, högst en decimal. */
export const formatMm = formatDecimal;
