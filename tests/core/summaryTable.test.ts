import { describe, expect, it } from 'vitest';
import { layoutTable, TABLE_COLUMN_GAP_MM } from '../../src/core/export/summaryTable';
import { estimateTextWidth, TEXT_SIZE_MM, wrapText } from '../../src/core/export/svgElements';

const HEADER = ['Nr', 'Del', 'Antal', 'Mått'];

describe('layoutTable', () => {
  it('ger varje kolumn plats för sin längsta text, så att kolumnerna inte går in i varandra', () => {
    const name = 'Takhalva (S2) (varav 1 spegelvänd)';
    const { columnLefts } = layoutTable(HEADER, [['7', name, '2', '112 × 131 mm']], 190);
    expect(columnLefts[2]! - columnLefts[1]!).toBeCloseTo(estimateTextWidth(name, TEXT_SIZE_MM) + TABLE_COLUMN_GAP_MM);
  });

  it('bryter delens namn när tabellen inte ryms på sidans bredd', () => {
    const name = 'Ett mycket långt namn '.repeat(10).trim();
    const layout = layoutTable(HEADER, [['1', name, '2', '10 × 10 mm']], 120);
    expect(layout.columnLefts[3]! + estimateTextWidth('10 × 10 mm', TEXT_SIZE_MM)).toBeLessThanOrEqual(120.001);
    expect(wrapText(name, layout.wrappedWidth, TEXT_SIZE_MM).length).toBeGreaterThan(1);
  });
});

describe('wrapText', () => {
  it('delar texten vid mellanslag så att varje rad ryms', () => {
    const lines = wrapText('Väggar med sned överkant går hela vägen ut i hörnen och de andra står mellan dem.', 60, TEXT_SIZE_MM);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(estimateTextWidth(line, TEXT_SIZE_MM)).toBeLessThanOrEqual(60);
  });
});
