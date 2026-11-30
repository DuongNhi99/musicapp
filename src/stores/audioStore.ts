import { create } from 'zustand';
import { audioEngine, gainToDb, type EngineStatus } from '@/services/audio/AudioEngine';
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
  status: audioEngine.status,
  error: audioEngine.error,
  muted: false,
  ensureStarted: async () => {
    const ok = await audioEngine.start();
    if (ok) audioEngine.setMasterVolume(gainToDb(useSettings.getState().masterVolume));
    return ok;
  },
  setMuted: (m) => {
    audioEngine.setMuted(m);
    set({ muted: m });
  },
}));

audioEngine.onStatus((status, error) => useAudio.setState({ status, error }));

useSettings.subscribe((s, prev) => {
  if (s.masterVolume !== prev.masterVolume && audioEngine.isRunning) audioEngine.setMasterVolume(gainToDb(s.masterVolume));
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
