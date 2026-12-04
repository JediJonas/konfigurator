import { describe, expect, it } from 'vitest';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { PAPER_FORMATS } from '../../src/core/layout/paper';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { summarizeDrawing } from '../../src/app/ui/drawingSummary';
import { designWithExtensions, extension } from '../domains/extensionFixtures';

describe('sammanfattningen under fliken Ritning', () => {
  const evaluation = evaluateDesign(designWithExtensions(extension('side-right')), gingerbreadDomain, (key) => gingerbreadDomain.strings[key] ?? key);
  const parts = evaluation.parts;
  const summarize = (buildSteps: { step: number; label: string }[]) =>
    summarizeDrawing({
      parts,
      placed: evaluation.placed,
      paper: PAPER_FORMATS.A4,
      resolveLabel: (key) => gingerbreadDomain.strings[key] ?? key,
      overview: { title: 'Hus', materialLabel: 'Deg', thickness: 4, buildSteps, notes: [] },
    });

  it('räknar alla delar som ska skäras', () => {
    expect(summarize([]).partCount).toBe(parts.length);
  });

  it('ger varje byggsteg numren på delarna som hör till det, som på ritningens första sida', () => {
    const steps = [...new Set(parts.map((part) => part.buildStep))].sort((a, b) => a - b).map((step) => ({ step, label: `Steg ${step}` }));
    const summary = summarize(steps);
    expect(summary.steps.map((step) => step.label)).toEqual(steps.map((step) => step.label));
    const numbers = summary.steps.flatMap((step) => step.partNumbers);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.length).toBeGreaterThan(0);
  });

  it('numrerar delarna i byggordning, så att varje steg har delar i en följd', () => {
    const steps = [...new Set(parts.map((part) => part.buildStep))].sort((a, b) => a - b).map((step) => ({ step, label: `Steg ${step}` }));
    const numbers = summarize(steps).steps.flatMap((step) => step.partNumbers);
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });
});
