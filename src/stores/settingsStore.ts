import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from '@/services/storage/db';

export type Theme = 'dark' | 'light';
export type SkillLevel = 'Beginner' | 'Basic' | 'Intermediate' | 'Advanced' | 'Expert';
export type FocusInstrument = 'piano' | 'guitar' | 'bass' | 'drums' | 'ukulele' | 'lyre' | 'violin' | 'voice' | 'other';

export interface Settings {
  displayName: string;
  theme: Theme;
  /** tuner calibration A4 in Hz */
  referencePitch: number;
  /** 0..1 master volume */
  masterVolume: number;
  dailyGoalMinutes: number;
  focusInstrument: FocusInstrument;
  skillLevel: SkillLevel;
  onboardingDone: boolean;
  preferFlats: boolean;
  showNoteLabels: boolean;
  showKeyboardHints: boolean;
  lastInstrumentRoute: string;
  /** reduce non-essential animations beyond the OS setting */
  reduceMotion: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  displayName: '',
  theme: 'dark',
  referencePitch: 440,
  masterVolume: 0.8,
  dailyGoalMinutes: 15,
  focusInstrument: 'guitar',
  skillLevel: 'Beginner',
  onboardingDone: false,
  preferFlats: false,
  showNoteLabels: true,
  showKeyboardHints: true,
  lastInstrumentRoute: '/studio/guitar',
  reduceMotion: false,
};

interface SettingsStore extends Settings {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  patch: (p: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set({ [key]: value } as Partial<Settings>),
      patch: (p) => set(p),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'musora-prefs',
      version: 1,
      partialize: (s) => {
        const { set: _s, patch: _p, reset: _r, ...rest } = s;
        void _s;
        void _p;
        void _r;
        return rest;
      },
    },
  ),
);

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#10141C' : '#F4F6F9');
}
// apply the persisted theme at startup (not only when it changes)
applyTheme(useSettings.getState().theme);

// Mirror preferences into IndexedDB so they are included in data export/import.
let mirrorTimer: number | undefined;
useSettings.subscribe((s) => {
  applyTheme(s.theme);
  window.clearTimeout(mirrorTimer);
  mirrorTimer = window.setTimeout(() => {
    const { set: _s, patch: _p, reset: _r, ...rest } = s;
    void _s;
    void _p;
    void _r;
    void db.kv.put({ key: 'settings', value: rest }).catch(() => undefined);
  }, 600);
});

export async function restoreSettingsFromDb() {
  const row = await db.kv.get('settings');
  if (row?.value && typeof row.value === 'object') useSettings.getState().patch({ ...DEFAULT_SETTINGS, ...(row.value as Partial<Settings>) });
}
