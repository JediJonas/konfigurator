import { describe, expect, it } from 'vitest';
import { chooseStepAlongU, readArrowKeyAction } from '../../src/app/ui/arrowKeyShortcut';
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
});
