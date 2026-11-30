import { create } from 'zustand';

/**
 * Tiny shell-level flag: is a backing track loaded? The layout reads this to
 * decide whether to load the (Tone.js-dependent) mini player at all, so the
 * player code stays out of the initial bundle until a track is opened.
 */
export const useMiniPlayerFlag = create<{ active: boolean }>(() => ({ active: false }));
