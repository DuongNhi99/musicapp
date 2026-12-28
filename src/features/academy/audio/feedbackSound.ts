import * as Tone from 'tone';
import { audioEngine } from '@/services/audio/AudioEngine';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';

const SOUNDS = {
  correct: [['E5', 0], ['A5', 0.09]],
  wrong: [['E4', 0], ['Eb4', 0.12]],
  done: [['C5', 0], ['E5', 0.11], ['G5', 0.22], ['C6', 0.33]],
} as const;

/** Short answer sound. Optional (Settings → Lesson sounds) and never essential: the result is always shown too. */
export async function playFeedback(kind: keyof typeof SOUNDS) {
  if (!useSettings.getState().lessonSounds || !(await useAudio.getState().ensureStarted())) return;
  const synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.005, decay: 0.12, sustain: 0.1, release: 0.25 }, volume: -16 }).connect(audioEngine.master);
  const t = audioEngine.now() + 0.02;
  SOUNDS[kind].forEach(([note, at]) => synth.triggerAttackRelease(note, 0.12, t + at));
  window.setTimeout(() => synth.dispose(), 1500);
}
