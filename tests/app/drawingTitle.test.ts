import { describe, expect, it } from 'vitest';
import { composeDrawingTitle } from '../../src/app/export/drawingRequest';

describe('ritningens rubrik', () => {
  it('har husets namn efter domänens när huset har ett namn', () => {
    expect(composeDrawingTitle('Pepparkakshus', 'Norrgården')).toBe('Pepparkakshus · Norrgården');
  });

  it('har bara domänens namn när huset saknar namn', () => {
    expect(composeDrawingTitle('Pepparkakshus', undefined)).toBe('Pepparkakshus');
    expect(composeDrawingTitle('Pepparkakshus', '  ')).toBe('Pepparkakshus');
  });
});
