import { describe, expect, it } from 'vitest';
import { findInstance } from '../../../src/core/model/instanceTree';
import { pasteInstances } from '../../../src/core/rules/pasteInstance';
import { listViolations } from '../../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../../src/domains/gingerbread';
import { designWithExtensions } from '../../domains/extensionFixtures';
import { windowOn } from '../../domains/openingFixtures';

const errorsOf = (design: Parameters<typeof listViolations>[0]) =>
  listViolations(design, gingerbreadDomain, (key) => key).filter((violation) => violation.level === 'error');

describe('klistra in flera kopior', () => {
  const design = designWithExtensions(windowOn('side-left', { sillHeight: 35 }, -40, 'F1'), windowOn('side-left', {}, 10, 'F2'));
  const copied = [findInstance(design.root, 'F1')!, findInstance(design.root, 'F2')!];

  it('lägger dem på en annan vägg med samma avstånd och höjd, mitt på väggen', () => {
    const pasted = pasteInstances(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', copied });
    const first = findInstance(pasted.root, 'S1:F1');
    const second = findInstance(pasted.root, 'S1:F2');
    expect(first?.attachment).toMatchObject({ socketId: 'side-right', u: -25 });
    expect(second?.attachment).toMatchObject({ socketId: 'side-right', u: 25 });
    expect(first?.params.sillHeight).toBe(35);
    expect(errorsOf(pasted)).toEqual([]);
  });

  it('flyttar gruppen förbi originalen på samma vägg', () => {
    const small = designWithExtensions(windowOn('side-left', { width: 20 }, -60, 'F1'), windowOn('side-left', { width: 20 }, -30, 'F2'));
    const originals = [findInstance(small.root, 'F1')!, findInstance(small.root, 'F2')!];
    const pasted = pasteInstances(small, gingerbreadDomain, { parentId: 'S1', socketId: 'side-left', copied: originals });
    expect(pasted).not.toBe(small);
    const copies = ['S1:F1', 'S1:F2'].map((id) => findInstance(pasted.root, id)?.attachment?.u ?? 0);
    expect(copies[1]! - copies[0]!).toBe(30);
    expect(copies[0]).toBeGreaterThan(-20);
    expect(errorsOf(pasted)).toEqual([]);
  });

  it('lägger gruppen ovanför originalen när de fyller väggen på sin höjd', () => {
    const row = [-60, -30, 0, 30, 60].map((u, index) => windowOn('side-left', { width: 20, height: 20, sillHeight: 10 }, u, `F${index + 1}`));
    const full = designWithExtensions(...row);
    const originals = ['F2', 'F3', 'F4'].map((id) => findInstance(full.root, id)!);
    const started = performance.now();
    const pasted = pasteInstances(full, gingerbreadDomain, { parentId: 'S1', socketId: 'side-left', copied: originals });
    expect(performance.now() - started).toBeLessThan(5000);
    const copies = ['S1:F1', 'S1:F2', 'S1:F3'].map((id) => findInstance(pasted.root, id));
    expect(copies.map((copy) => copy?.attachment?.u)).toEqual([-30, 0, 30]);
    expect(new Set(copies.map((copy) => copy?.params.sillHeight)).size).toBe(1);
    expect(copies[0]?.params.sillHeight).toBeGreaterThan(30);
    expect(errorsOf(pasted)).toEqual([]);
  });

  it('lämnar designen orörd när de inte ryms', () => {
    const wide = [windowOn('side-left', {}, -500, 'F1'), windowOn('side-left', {}, 500, 'F2')];
    expect(pasteInstances(design, gingerbreadDomain, { parentId: 'S1', socketId: 'side-right', copied: wide })).toBe(design);
  });
});
