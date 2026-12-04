import { describe, expect, it } from 'vitest';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { summarizeDrawing } from '../../src/app/ui/drawingSummary';
import { designWithExtensions } from '../domains/extensionFixtures';

describe('sammanfattningen under fliken Ritning', () => {
  const parts = buildParts(designWithExtensions(), gingerbreadDomain);

  it('räknar alla delar som ska skäras', () => {
    expect(summarizeDrawing(parts, []).partCount).toBe(parts.length);
  });

  it('ger varje byggsteg numren på delarna som hör till det, som på ritningens första sida', () => {
    const steps = [...new Set(parts.map((part) => part.buildStep))].sort((a, b) => a - b).map((step) => ({ step, label: `Steg ${step}` }));
    const summary = summarizeDrawing(parts, steps);
    expect(summary.steps.map((step) => step.label)).toEqual(steps.map((step) => step.label));
    const numbers = summary.steps.flatMap((step) => step.partNumbers);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.length).toBeGreaterThan(0);
  });
});
