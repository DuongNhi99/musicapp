import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isLyreKey, isLyreSize, type LyreKey, type LyreSize } from '@/utils/music/lyre';

/** The user's own lyre — shared by the lyre studio, the tuner and the sheet player. */
interface LyreSetup {
  size: LyreSize;
  /** major key the strings are tuned to */
  tunedTo: LyreKey;
  /** low strings on the right: makers string lyres both ways */
  mirrored: boolean;
  patch: (p: Partial<Pick<LyreSetup, 'size' | 'tunedTo' | 'mirrored'>>) => void;
}

export const useLyre = create<LyreSetup>()(
  persist(
    (set) => ({
      size: '16',
      tunedTo: 'C',
      mirrored: false,
      patch: (p) => set(p),
    }),
    {
      name: 'musora-lyre',
      partialize: ({ size, tunedTo, mirrored }) => ({ size, tunedTo, mirrored }),
      merge: (stored, current) => {
        const s = (stored ?? {}) as Partial<LyreSetup>;
        return {
          ...current,
          size: isLyreSize(s.size) ? s.size : current.size,
          tunedTo: isLyreKey(s.tunedTo) ? s.tunedTo : current.tunedTo,
          mirrored: s.mirrored === true,
        };
      },
    },
  ),
);
