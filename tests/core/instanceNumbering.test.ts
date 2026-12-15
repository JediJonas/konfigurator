import { describe, expect, it } from 'vitest';
import type { Instance } from '../../src/core/model/design';
import { listInstances, removeInstance } from '../../src/core/model/instanceTree';
import {
  findRemoval,
  nextInstanceId,
  readShownNumber,
  removeAllAndRenumber,
  removeAndRenumber,
  renumberInstances,
} from '../../src/core/model/instanceNumbering';

const node = (id: string, type: string, children: Instance[] = []): Instance => ({ id, type, params: { name: id }, children });
const idsOf = (root: Instance) => listInstances(root).map((instance) => instance.id);

/** S1 med S2 och S3 på sig, S4 på S3; fönster S1:F1 på S1, S2:F1 och S2:F2 på S2; skorsten S1:SK1 på S1. */
const root: Instance = node('plate', 'plate', [
  node('S1', 'section', [
    node('S1:F1', 'window'),
    node('S2', 'section', [node('S2:F1', 'window'), node('S2:F2', 'window')]),
    node('S3', 'section', [node('S4', 'section', [node('S4:F1', 'window')])]),
    node('S1:SK1', 'chimney'),
  ]),
]);

describe('id efter sektion', () => {
  it('räknar fönster från 1 under varje sektion och sektioner i hela huset', () => {
    expect(nextInstanceId(root, 'S2', 'window', 'F')).toBe('S2:F3');
    expect(nextInstanceId(root, 'S3', 'window', 'F')).toBe('S3:F1');
    expect(nextInstanceId(root, 'S4', 'section', 'S')).toBe('S5');
    expect(nextInstanceId(root, 'plate', 'section', 'S')).toBe('S5');
  });

  it('väljer det första lediga numret', () => {
    expect(nextInstanceId(removeInstance(root, 'S2:F1'), 'S2', 'window', 'F')).toBe('S2:F1');
  });

  it('räknar fönstret i en takkupa under kupan', () => {
    const withDormer = node('plate', 'plate', [node('S1', 'section', [node('S1:K1', 'dormer')])]);
    expect(nextInstanceId(withDormer, 'S1:K1', 'window', 'F')).toBe('S1:K1:F1');
  });

  it('visar numret i sista ledet', () => {
    expect(readShownNumber('S2:F3')).toBe(3);
    expect(readShownNumber('S1:K1:F1')).toBe(1);
    expect(readShownNumber('S4')).toBe(4);
    expect(readShownNumber('plate')).toBeUndefined();
  });

  it('gör om löpnummer i hela huset till id efter sektion, i samma ordning', () => {
    const old = node('plate', 'plate', [
      node('S1', 'section', [
        node('F3', 'window'),
        node('F1', 'window'),
        node('S2', 'section', [node('F2', 'window'), node('D1', 'door')]),
        node('K1', 'dormer', [node('F4', 'window')]),
      ]),
    ]);
    expect(idsOf(renumberInstances(old).root)).toEqual(['S1', 'S1:F2', 'S1:F1', 'S2', 'S2:F1', 'S2:D1', 'S1:K1', 'S1:K1:F1']);
  });
});

describe('numrering efter borttagning', () => {
  it('flyttar ner numren efter den borttagna sektionen, S3 blir S2 och S4 blir S3 med sina fönster', () => {
    const removal = removeAndRenumber(root, 'S2');
    expect(idsOf(removal.root)).toEqual(['S1', 'S1:F1', 'S2', 'S3', 'S3:F1', 'S1:SK1']);
    expect(removal.renames).toEqual(
      new Map([
        ['S3', 'S2'],
        ['S4', 'S3'],
        ['S4:F1', 'S3:F1'],
      ]),
    );
    expect(removal.removedIds).toEqual(['S2', 'S2:F1', 'S2:F2']);
  });

  it('behåller samma objekt under nya id:n', () => {
    const removal = removeAndRenumber(root, 'S2');
    const formerS3 = removal.root.children[0]!.children[1]!;
    expect(formerS3.params.name).toBe('S3');
    expect(formerS3.children[0]!.id).toBe('S3');
    expect(formerS3.children[0]!.params.name).toBe('S4');
  });

  it('numrerar om fönstren på samma sektion när ett fönster tas bort', () => {
    const removal = removeAndRenumber(root, 'S2:F1');
    expect(removal.renames).toEqual(new Map([['S2:F2', 'S2:F1']]));
  });

  it('ändrar inget när det sista numret tas bort', () => {
    expect(removeAndRenumber(root, 'S1:SK1').renames.size).toBe(0);
  });

  it('lämnar id:n med andra mönster', () => {
    const odd: Instance = node('plate', 'plate', [node('S2', 'section'), node('Sx', 'section'), node('S05', 'section')]);
    expect(idsOf(renumberInstances(odd).root)).toEqual(['S1', 'Sx', 'S05']);
  });

  it('hittar borttagningen mellan två designer, så att den kan ångras', () => {
    const after = removeAndRenumber(root, 'S2').root;
    expect(findRemoval(root, after)?.removedId).toBe('S2');
    expect(findRemoval(after, root)).toBeUndefined();
  });
});

describe('flera objekt tas bort på en gång', () => {
  it('tar bort S2 och S4 med deras fönster och numrerar om resten, med id:n från före borttagningen', () => {
    const removal = removeAllAndRenumber(root, ['S2', 'S4']);
    expect(idsOf(removal.root)).toEqual(['S1', 'S1:F1', 'S2', 'S1:SK1']);
    expect(removal.renames).toEqual(new Map([['S3', 'S2']]));
    expect(removal.removedIds.sort()).toEqual(['S2', 'S2:F1', 'S2:F2', 'S4', 'S4:F1']);
  });

  it('hoppar över ett fönster som redan försvann med sin sektion', () => {
    const removal = removeAllAndRenumber(root, ['S2', 'S2:F1']);
    expect(idsOf(removal.root)).toEqual(idsOf(removeAndRenumber(root, 'S2').root));
  });
});
