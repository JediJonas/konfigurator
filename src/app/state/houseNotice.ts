import { create } from 'zustand';

/** Vad som hände med huset: det öppnades från en länk, länken gick inte att öppna eller huset skalades. */
export type HouseNoticeKind = 'linkOpened' | 'linkFailed' | 'houseScaled';

interface HouseNoticeState {
  notice?: HouseNoticeKind;
  /** Hur stort huset blev i procent av förut, när det skalades. */
  scalePercent?: number;
  showNotice: (notice: HouseNoticeKind, scalePercent?: number) => void;
  dismissNotice: () => void;
}

/** Ett meddelande om huset, som visas ovanpå 3D-vyn. */
export const useHouseNotice = create<HouseNoticeState>((set) => ({
  showNotice: (notice, scalePercent) => set({ notice, scalePercent }),
  dismissNotice: () => set({ notice: undefined, scalePercent: undefined }),
}));
