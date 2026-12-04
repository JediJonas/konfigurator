import type { Design } from '../../core/model/design';
import type { DrawingRequest } from '../../core/export/drawingDocument';
import type { PaperFormat } from '../../core/layout/paper';
import type { Part } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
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
  };
}

/** Ritningens rubrik: domänens namn och husets namn när det har ett, t.ex. "Pepparkakshus · Norrgården" (ägarens önskan). */
export function composeDrawingTitle(domainName: string, houseName: string | undefined): string {
  const name = houseName?.trim();
  return name ? `${domainName} · ${name}` : domainName;
}
