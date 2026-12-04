import type { Part } from '../../core/model/part';
import { groupIdenticalParts } from '../../core/layout/partGroups';
import type { DrawingRequest } from '../../core/export/drawingDocument';

/** Ett steg i byggordningen med numren på delarna som hör till det, som på ritningens första sida. */
export interface BuildStepSummary {
  label: string;
  partNumbers: number[];
}

/** Det fliken Ritning visar bredvid sidorna: hur många delar som ska skäras och i vilken ordning de byggs. */
export function summarizeDrawing(parts: readonly Part[], buildSteps: DrawingRequest['overview']['buildSteps']): { partCount: number; steps: BuildStepSummary[] } {
  const groups = groupIdenticalParts(parts);
  return {
    partCount: groups.reduce((sum, group) => sum + group.count, 0),
    steps: buildSteps.map((step) => ({ label: step.label, partNumbers: groups.filter((group) => group.buildStep === step.step).map((group) => group.number) })),
  };
}
