import { describe, expect, it } from 'vitest';
import { selectCurrentItem } from '../../src/app/ui/currentItemFrame';

describe('selectCurrentItem', () => {
  it('ramar inte in huset', () => {
    expect(selectCurrentItem([{ kind: 'house' }])).toBeUndefined();
  });

  it('ramar in brödsmulans sista objekt', () => {
    expect(
      selectCurrentItem([
        { kind: 'house' },
        { kind: 'instance', instanceId: 'S1' },
        { kind: 'place', instanceId: 'S1', place: { wallPartId: 'S1/side-right' }, labelKey: 'x' },
        { kind: 'instance', instanceId: 'S1:F1' },
      ]),
    ).toBe('[data-instance-id="S1:F1"]');
  });

  it('ramar in väggen eller taket inuti sektionen', () => {
    expect(
      selectCurrentItem([
        { kind: 'house' },
        { kind: 'instance', instanceId: 'S1' },
        { kind: 'place', instanceId: 'S1', place: { wallPartId: 'S1/side-right' }, labelKey: 'x' },
      ]),
    ).toBe('[data-instance-id="S1"] [data-group-key="S1/side-right"]');
    expect(
      selectCurrentItem([
        { kind: 'house' },
        { kind: 'instance', instanceId: 'S1' },
        { kind: 'place', instanceId: 'S1', place: { groupKey: 'roof' }, labelKey: 'roof' },
      ]),
    ).toBe('[data-instance-id="S1"] [data-group-key="roof"]');
  });
});
