import { describe, expect, it } from 'vitest';
import { describeParams } from '../../src/core/model/paramForm';
import { coreStrings } from '../../src/core/text/strings.sv';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { gingerbreadStrings } from '../../src/domains/gingerbread/strings.sv';
import { WALL_PARAMS } from '../../src/domains/gingerbread/objects/sectionSockets';
import { uiStrings } from '../../src/app/ui/strings.sv';

/** Felmeddelandena följer standarden i CLAUDE.md (Texter i gränssnittet). */
const MAX_ERROR_WORDS = 45;
const MAX_ERROR_SENTENCES = 3;
const MAX_HINT_WORDS = 20;

const errorMessages: [string, string][] = [
  ...Object.entries(gingerbreadStrings).filter(([key]) => key.startsWith('rule.') || key.startsWith('cannotAdd.')),
  ['core.openingSplitsPart', coreStrings.openingSplitsPart],
  ['core.noSizeFits', coreStrings.noSizeFits],
  ['core.cannotAttachHere', coreStrings.cannotAttachHere],
  ['ui.cannotAdd', uiStrings.cannotAdd],
  ['ui.noRoomToMove', uiStrings.noRoomToMove],
];

const hints: [string, string][] = [
  ...Object.entries(gingerbreadStrings).filter(([key]) => key.startsWith('hint.') || key.startsWith('offsetHint.')),
  ['ui.offsetAlongSocketHint', uiStrings.offsetAlongSocketHint],
];

/** Meningarna, delade efter punkt följd av mellanslag, utan att räkna "t.ex.". */
function splitSentences(text: string): string[] {
  return text.replaceAll('t.ex.', 'tex').split(/\.\s+/);
}

function countWords(text: string): number {
  return text.split(/\s+/).length;
}

describe('felmeddelanden', () => {
  it.each(errorMessages)('%s är kort och slutar med punkt', (_key, message) => {
    expect(message.endsWith('.')).toBe(true);
    expect(countWords(message)).toBeLessThanOrEqual(MAX_ERROR_WORDS);
    expect(splitSentences(message).length).toBeLessThanOrEqual(MAX_ERROR_SENTENCES);
  });

  it.each(errorMessages)('%s använder inga kodord, semikolon eller parenteser', (_key, message) => {
    expect(message).not.toMatch(/kopplingspunkt|objekt|[;()]/i);
  });

  it.each(errorMessages)('%s anger mått i mm', (_key, message) => {
    expect(message).not.toMatch(/\d\s*cm\b/);
  });
});

describe('hjälptexter', () => {
  it.each(hints)('%s är en eller två korta meningar', (_key, hint) => {
    expect(hint.endsWith('.')).toBe(true);
    expect(countWords(hint)).toBeLessThanOrEqual(MAX_HINT_WORDS);
    expect(splitSentences(hint).length).toBeLessThanOrEqual(2);
  });

  it('varje fälts och väggs hjälptext finns bland domänens texter', () => {
    const fieldHintKeys = gingerbreadDomain.objectTypes.flatMap((objectType) => describeParams(objectType.params).flatMap((field) => field.meta.hintKey ?? []));
    const wallHintKeys = Object.values(WALL_PARAMS).flatMap((params) => params.flatMap((param) => param.hintKey ?? []));
    const hintKeys = [...fieldHintKeys, ...wallHintKeys];
    expect(hintKeys.length).toBeGreaterThan(0);
    for (const key of hintKeys) expect(gingerbreadStrings[key], key).toBeDefined();
  });

  it('fältens etiketter förklarar inte sig själva i parentes', () => {
    const labels = Object.entries(gingerbreadStrings).filter(([key]) => key.startsWith('param.') || key.startsWith('offset.'));
    for (const [key, label] of labels) expect(label, key).not.toMatch(/\(/);
  });
});
