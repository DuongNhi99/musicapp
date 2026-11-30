import { create } from 'zustand';
import { audioBus, gainToDb, type EngineStatus } from '@/services/audio/audioBus';
import { useSettings } from './settingsStore';

interface AudioState {
  status: EngineStatus;
  error?: string;
  muted: boolean;
  /** Start/resume audio. Call from a user gesture handler. */
  ensureStarted: () => Promise<boolean>;
  setMuted: (m: boolean) => void;
}

export const useAudio = create<AudioState>((set) => ({
  status: audioBus.status,
  error: audioBus.error,
  muted: false,
  ensureStarted: async () => {
    // the Tone.js engine is loaded on first use (kept out of the initial bundle)
    const engine = await audioBus.loadEngine();
    const ok = await engine.start();
    if (ok) engine.setMasterVolume(gainToDb(useSettings.getState().masterVolume));
    return ok;
  },
  setMuted: (m) => {
    audioBus.setMuted(m);
    set({ muted: m });
  },
}));

audioBus.onStatus((status, error) => useAudio.setState({ status, error }));

useSettings.subscribe((s, prev) => {
  if (s.masterVolume !== prev.masterVolume && audioBus.engine?.isRunning) audioBus.engine.setMasterVolume(gainToDb(s.masterVolume));
});

/** Unlock audio on the very first user gesture anywhere in the app. */
export function installAudioUnlock() {
  const unlock = () => {
    void useAudio.getState().ensureStarted();
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}
