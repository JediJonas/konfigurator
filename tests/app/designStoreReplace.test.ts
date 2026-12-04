import { describe, expect, it } from 'vitest';
import { useDesignStore } from '../../src/app/state/designStore';

const store = useDesignStore;

describe('replaceDesign i designStore', () => {
  it('visar huset med vinkeln som sparades förra gången', () => {
    const before = store.getState().viewRequest.count;
    const view = { position: [400, 300, 500] as [number, number, number], target: [0, 60, 0] as [number, number, number] };
    store.getState().replaceDesign(store.getState().design, 'Mitt hus', view);
    expect(store.getState().viewRequest).toEqual({ count: before + 1, view });
  });

  it('låter kameran vara när ingen vinkel sparades', () => {
    const request = store.getState().viewRequest;
    store.getState().replaceDesign(store.getState().design);
    expect(store.getState().viewRequest).toBe(request);
  });
});
