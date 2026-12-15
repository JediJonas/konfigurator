import { describe, expect, it } from 'vitest';
import type { Design } from '../../../src/core/model/design';
import { findInstance } from '../../../src/core/model/instanceTree';
import { stepInstances } from '../../../src/core/rules/stepInstances';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { designWithExtensions } from '../../domains/extensionFixtures';
import { doorOn, windowOn } from '../../domains/openingFixtures';

function instanceIn(design: Design | undefined, id: string) {
  if (!design) throw new Error('Steget gick inte');
  return findInstance(design.root, id);
}

// Två fönster på 30 mm med 5 mm vägg emellan, det minsta som tillåts.
const twoWindows = () => designWithExtensions(windowOn('side-right', {}, -20, 'F1'), windowOn('side-right', {}, 15, 'F2'));

describe('piltangenterna med flera markerade objekt', () => {
  it('flyttar två fönster tätt intill varandra åt samma håll, det främsta först', () => {
    for (const direction of [1, -1] as const) {
      const moved = stepInstances(twoWindows(), gingerbreadDomain, [
        { kind: 'along', instanceId: 'F1', direction },
        { kind: 'along', instanceId: 'F2', direction },
      ]);
      expect(instanceIn(moved, 'F1')?.attachment?.u).toBe(-20 + direction * 5);
      expect(instanceIn(moved, 'F2')?.attachment?.u).toBe(15 + direction * 5);
    }
  });

  it('flyttar inget när ett av objekten inte kan flyttas, så att de håller ihop', () => {
    let design: Design | undefined = twoWindows();
    let last = design;
    while (design) {
      last = design;
      design = stepInstances(design, gingerbreadDomain, [
        { kind: 'along', instanceId: 'F1', direction: 1 },
        { kind: 'along', instanceId: 'F2', direction: 1 },
      ]);
    }
    const gap = (instanceIn(last, 'F2')?.attachment?.u ?? 0) - (instanceIn(last, 'F1')?.attachment?.u ?? 0);
    expect(gap).toBe(35);
  });

  it('ändrar bredden på två objekt i ett steg', () => {
    const design = designWithExtensions(windowOn('side-right', {}, -40, 'F1'), doorOn('side-left'));
    const resized = stepInstances(design, gingerbreadDomain, [
      { kind: 'param', instanceId: 'F1', key: 'width', direction: 1 },
      { kind: 'param', instanceId: 'D1', key: 'width', direction: 1 },
    ]);
    expect(instanceIn(resized, 'F1')?.params.width).toBe(35);
    expect(instanceIn(resized, 'D1')?.params.width).toBe(40);
  });

  it('gör inget utan steg', () => {
    expect(stepInstances(twoWindows(), gingerbreadDomain, [])).toBeUndefined();
  });
});
