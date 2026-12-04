import { describe, expect, it } from 'vitest';
import type { Design } from '../../../src/core/model/design';
import { findInstance } from '../../../src/core/model/instanceTree';
import { stepAlongSocket, stepParam } from '../../../src/core/rules/stepInstance';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { designWithExtensions, extension } from '../../domains/extensionFixtures';
import { windowOn } from '../../domains/openingFixtures';

function instanceIn(design: Design | undefined, id: string) {
  if (!design) throw new Error('Steget gick inte');
  return findInstance(design.root, id);
}

describe('piltangenterna flyttar och ändrar storlek ett steg i taget', () => {
  it('flyttar ett fönster ett snäppsteg längs väggen åt båda hållen', () => {
    const design = designWithExtensions(windowOn('side-right'));
    expect(instanceIn(stepAlongSocket(design, gingerbreadDomain, 'F1', 1), 'F1')?.attachment?.u).toBe(5);
    expect(instanceIn(stepAlongSocket(design, gingerbreadDomain, 'F1', -1), 'F1')?.attachment?.u).toBe(-5);
  });

  it('stannar vid väggens ände, där fönstret inte längre har vägg runt sig', () => {
    let design: Design | undefined = designWithExtensions(windowOn('side-right'));
    let last = design;
    while (design) {
      last = design;
      design = stepAlongSocket(design, gingerbreadDomain, 'F1', 1);
    }
    const u = findInstance(last.root, 'F1')?.attachment?.u ?? 0;
    // Väggen är 180 mm och fönstret 30 mm, med minst 15 mm vägg runt det.
    expect(u).toBeGreaterThan(40);
    expect(u).toBeLessThan(90);
  });

  it('flyttar en tillbyggnad förbi hörnet, där den blir en sektion bredvid', () => {
    let design: Design | undefined = designWithExtensions(extension('side-right', undefined, 50));
    design = stepAlongSocket(design, gingerbreadDomain, 'S2', 1);
    expect(instanceIn(design, 'S2')?.attachment).toMatchObject({ u: 55, socketId: 'beside-side-right' });
  });

  it('ändrar fönstrets höjd över golvet, bredd och höjd med fältets steg', () => {
    const design = designWithExtensions(windowOn('side-right'));
    expect(instanceIn(stepParam(design, gingerbreadDomain, { instanceId: 'F1', key: 'sillHeight', direction: 1 }), 'F1')?.params.sillHeight).toBe(35);
    expect(instanceIn(stepParam(design, gingerbreadDomain, { instanceId: 'F1', key: 'width', direction: -1 }), 'F1')?.params.width).toBe(25);
    expect(instanceIn(stepParam(design, gingerbreadDomain, { instanceId: 'F1', key: 'height', direction: 1 }), 'F1')?.params.height).toBe(45);
  });

  it('ändrar inte höjden på ett runt fönster, som bara har bredd', () => {
    const design = designWithExtensions(windowOn('side-right', { shape: 'circle' }));
    expect(stepParam(design, gingerbreadDomain, { instanceId: 'F1', key: 'height', direction: 1 })).toBeUndefined();
  });

  it('går inte under schemats minsta värde', () => {
    const design = designWithExtensions(windowOn('side-right', { sillHeight: 10 }));
    const lowest = findInstance(design.root, 'F1')?.params.sillHeight;
    let current: Design | undefined = design;
    let last = design;
    for (let count = 0; current && count < 10; count++) {
      last = current;
      current = stepParam(current, gingerbreadDomain, { instanceId: 'F1', key: 'sillHeight', direction: -1 });
    }
    expect(current).toBeUndefined();
    expect(findInstance(last.root, 'F1')?.params.sillHeight).toBeLessThanOrEqual(lowest as number);
  });
});
