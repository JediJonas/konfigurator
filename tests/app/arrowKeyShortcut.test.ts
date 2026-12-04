import { describe, expect, it } from 'vitest';
import { chooseArrowKeyStep, chooseStepAlongU, readArrowKeyAction } from '../../src/app/ui/arrowKeyShortcut';
import { placeInstances } from '../../src/core/pipeline/placeInstances';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions } from '../domains/extensionFixtures';
import { windowOn } from '../domains/openingFixtures';
import { vec3 } from '../../src/core/geometry/vector';

const plain = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

describe('piltangenterna i 3D-vyn', () => {
  it('flyttar med pilarna och ändrar storleken med Skift', () => {
    expect(readArrowKeyAction({ ...plain, key: 'ArrowRight' })).toEqual({ kind: 'move-across', screenDirection: 1 });
    expect(readArrowKeyAction({ ...plain, key: 'ArrowDown' })).toEqual({ kind: 'move-up', direction: -1 });
    expect(readArrowKeyAction({ ...plain, key: 'ArrowLeft', shiftKey: true })).toEqual({ kind: 'resize', dimension: 'width', direction: -1 });
    expect(readArrowKeyAction({ ...plain, key: 'ArrowUp', shiftKey: true })).toEqual({ kind: 'resize', dimension: 'height', direction: 1 });
  });

  it('lämnar Ctrl, Cmd och Alt åt webbläsaren och andra tangenter i fred', () => {
    expect(readArrowKeyAction({ ...plain, key: 'ArrowRight', metaKey: true })).toBeUndefined();
    expect(readArrowKeyAction({ ...plain, key: 'ArrowRight', ctrlKey: true })).toBeUndefined();
    expect(readArrowKeyAction({ ...plain, key: 'ArrowUp', altKey: true })).toBeUndefined();
    expect(readArrowKeyAction({ ...plain, key: 'a' })).toBeUndefined();
  });

  it('flyttar åt höger på skärmen både framifrån och bakifrån', () => {
    // Väggen ses framifrån när kameran tittar mot −z; bildens höger är då +x.
    const front = { position: [0, 100, 500] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    const back = { position: [0, 100, -500] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    expect(chooseStepAlongU(vec3(1, 0, 0), front, 1)).toBe(1);
    expect(chooseStepAlongU(vec3(1, 0, 0), front, -1)).toBe(-1);
    expect(chooseStepAlongU(vec3(1, 0, 0), back, 1)).toBe(-1);
  });

  it('följer fältets håll när man tittar längs väggen eller vyn saknas', () => {
    const along = { position: [500, 100, 0] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    // Fältet visar −u, så höger är −u.
    expect(chooseStepAlongU(vec3(1, 0, 0), along, 1)).toBe(-1);
    expect(chooseStepAlongU(vec3(1, 0, 0), undefined, 1)).toBe(-1);
  });

  const placed = placeInstances(designWithExtensions(windowOn('side-right')), gingerbreadDomain);
  const section = placed.find((entry) => entry.instance.id === 'S1');
  const window = placed.find((entry) => entry.instance.id === 'F1');
  if (!section || !window) throw new Error('Saknar S1 eller F1');
  const wallTarget = (socketId: string) => {
    const socket = section.sockets.find((candidate) => candidate.id === socketId);
    if (!socket) throw new Error(`Saknar ${socketId}`);
    return { kind: 'socket' as const, entry: section, socket };
  };

  it('ändrar en vald väggs längd och höjd med Skift, men flyttar inget utan', () => {
    const resize = (key: string) => readArrowKeyAction({ ...plain, key, shiftKey: true });
    expect(chooseArrowKeyStep(resize('ArrowRight')!, wallTarget('side-right'))).toEqual({ kind: 'param', key: 'depth', direction: 1 });
    expect(chooseArrowKeyStep(resize('ArrowLeft')!, wallTarget('gable-front'))).toEqual({ kind: 'param', key: 'width', direction: -1 });
    expect(chooseArrowKeyStep(resize('ArrowUp')!, wallTarget('side-right'))).toEqual({ kind: 'param', key: 'wallHeight', direction: 1 });
    expect(chooseArrowKeyStep(readArrowKeyAction({ ...plain, key: 'ArrowRight' })!, wallTarget('side-right'))).toBeUndefined();
  });

  it('flyttar ett fönster och ändrar dess höjd över golvet och storlek', () => {
    const target = { kind: 'object' as const, entry: window };
    expect(chooseArrowKeyStep({ kind: 'move-across', screenDirection: 1 }, target)).toMatchObject({ kind: 'along', screenDirection: 1 });
    expect(chooseArrowKeyStep({ kind: 'move-up', direction: -1 }, target)).toEqual({ kind: 'param', key: 'sillHeight', direction: -1 });
    expect(chooseArrowKeyStep({ kind: 'resize', dimension: 'width', direction: 1 }, target)).toEqual({ kind: 'param', key: 'width', direction: 1 });
  });

  it('ändrar sektionens bredd och vägghöjd när sektionen är vald', () => {
    const target = { kind: 'section' as const, entry: section, isRemovable: false };
    expect(chooseArrowKeyStep({ kind: 'resize', dimension: 'height', direction: 1 }, target)).toEqual({ kind: 'param', key: 'wallHeight', direction: 1 });
    // Sektionen på fatet sitter inte längs någon vägg.
    expect(chooseArrowKeyStep({ kind: 'move-across', screenDirection: 1 }, target)).toBeUndefined();
  });
});
