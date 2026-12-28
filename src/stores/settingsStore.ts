import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from '@/services/storage/db';
import { getLanguage, isLanguage, PREFS_KEY, type Language } from '@/i18n';

export type Theme = 'dark' | 'light';
export type SkillLevel = 'Beginner' | 'Basic' | 'Intermediate' | 'Advanced' | 'Expert';
export type FocusInstrument = 'piano' | 'guitar' | 'bass' | 'drums' | 'ukulele' | 'lyre' | 'violin' | 'voice' | 'other';

export interface Settings {
  language: Language;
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
  /** short right / wrong sounds in lessons */
  lessonSounds: boolean;
  lastInstrumentRoute: string;
  /** reduce non-essential animations beyond the OS setting */
  reduceMotion: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  // main.tsx activates the saved or browser language before this module is evaluated
  language: getLanguage(),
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
  lessonSounds: true,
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
      reset: () => set({ ...DEFAULT_SETTINGS, language: getLanguage() }),
    }),
    {
      name: PREFS_KEY,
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
function mirrorToDb(s: SettingsStore) {
  const { set: _s, patch: _p, reset: _r, ...rest } = s;
  void _s;
  void _p;
  void _r;
  return db.kv.put({ key: 'settings', value: rest }).catch(() => undefined);
}
let mirrorTimer: number | undefined;
useSettings.subscribe((s, prev) => {
  applyTheme(s.theme);
  window.clearTimeout(mirrorTimer);
  if (s.language !== prev.language && s.language !== getLanguage()) {
    // Text is also resolved in module-level constants, so a new language needs a fresh page.
    void mirrorToDb(s).then(() => window.location.reload());
    return;
  }
  mirrorTimer = window.setTimeout(() => void mirrorToDb(s), 600);
});

export async function restoreSettingsFromDb() {
  const row = await db.kv.get('settings');
  if (!row?.value || typeof row.value !== 'object') return;
  const saved = row.value as Partial<Settings>;
  // backups made before languages existed keep the current one
  useSettings.getState().patch({ ...DEFAULT_SETTINGS, ...saved, language: isLanguage(saved.language) ? saved.language : getLanguage() });
}
