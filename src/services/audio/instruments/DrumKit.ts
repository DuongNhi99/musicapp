import * as Tone from 'tone';
import { audioEngine } from '../AudioEngine';
import { tr } from '@/i18n';

export type DrumVoiceId = 'kick' | 'snare' | 'clap' | 'hihat' | 'openhat' | 'tom-high' | 'tom-mid' | 'tom-low' | 'crash' | 'ride' | 'rim' | 'cowbell';

export interface DrumVoiceMeta {
  id: DrumVoiceId;
  name: string;
  short: string;
  key: string;
  color: 'amber' | 'blue' | 'green' | 'slate';
}

export const DRUM_VOICES: DrumVoiceMeta[] = [
  { id: 'crash', name: tr('Crash'), short: 'CR', key: 'Q', color: 'amber' },
  { id: 'ride', name: tr('Ride'), short: 'RD', key: 'W', color: 'amber' },
  { id: 'openhat', name: tr('Open Hi-hat'), short: 'OH', key: 'E', color: 'amber' },
  { id: 'cowbell', name: tr('Cowbell'), short: 'CB', key: 'R', color: 'slate' },
  { id: 'tom-high', name: tr('High Tom'), short: 'T1', key: 'A', color: 'blue' },
  { id: 'tom-mid', name: tr('Mid Tom'), short: 'T2', key: 'S', color: 'blue' },
  { id: 'tom-low', name: tr('Floor Tom'), short: 'T3', key: 'D', color: 'blue' },
  { id: 'hihat', name: tr('Closed Hi-hat'), short: 'HH', key: 'F', color: 'amber' },
  { id: 'kick', name: tr('Kick'), short: 'KK', key: 'Z', color: 'green' },
  { id: 'snare', name: tr('Snare'), short: 'SN', key: 'X', color: 'slate' },
  { id: 'clap', name: tr('Clap'), short: 'CL', key: 'C', color: 'slate' },
  { id: 'rim', name: tr('Rimshot'), short: 'RM', key: 'V', color: 'slate' },
];

/**
 * Synthesized drum kit (no external samples): membrane/noise/metal models tuned
 * per voice. Each voice triggers on the audio clock, so it can be scheduled by
 * the step sequencer with sample-accurate timing.
 */
class DrumVoices {
  readonly output = new Tone.Volume(-2);
  private kick = new Tone.MembraneSynth({ pitchDecay: 0.045, octaves: 6, oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.42, sustain: 0, release: 0.1 }, volume: 2 });
  private snareBody = new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 }, volume: -8 });
  private snareNoise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.05 }, volume: -8 });
  private snareFilter = new Tone.Filter({ type: 'highpass', frequency: 1400 });
  private clapNoise = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 }, volume: -6 });
  private clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1.2 });
  private hat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.01 }, volume: -12 });
  private openHat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.12 }, volume: -14 });
  private hatFilter = new Tone.Filter({ type: 'highpass', frequency: 7000 });
  private toms = new Tone.MembraneSynth({ pitchDecay: 0.06, octaves: 2.5, envelope: { attack: 0.001, decay: 0.5, sustain: 0, release: 0.1 }, volume: -4 });
  private crash = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 0.4 }, volume: -16 });
  private crashFilter = new Tone.Filter({ type: 'highpass', frequency: 4200 });
  private ride = new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.9, release: 0.2 }, harmonicity: 5.1, modulationIndex: 20, resonance: 5200, octaves: 1.2, volume: -26 });
  private rim = new Tone.MembraneSynth({ pitchDecay: 0.005, octaves: 1, envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 }, volume: -6 });
  private cowbell = new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.3, release: 0.1 }, harmonicity: 1.4, modulationIndex: 2, resonance: 800, octaves: 0.5, volume: -22 });
  private unregister: () => void;
  private nodes: { dispose(): unknown }[];

  constructor() {
    this.output.connect(audioEngine.master);
    this.kick.connect(this.output);
    this.snareBody.connect(this.output);
    this.snareNoise.chain(this.snareFilter, this.output);
    this.clapNoise.chain(this.clapFilter, this.output);
    this.hat.chain(this.hatFilter, this.output);
    this.openHat.connect(this.hatFilter);
    this.toms.connect(this.output);
    this.crash.chain(this.crashFilter, this.output);
    this.ride.connect(this.output);
    this.rim.connect(this.output);
    this.cowbell.connect(this.output);
    this.nodes = [this.kick, this.snareBody, this.snareNoise, this.snareFilter, this.clapNoise, this.clapFilter, this.hat, this.openHat, this.hatFilter, this.toms, this.crash, this.crashFilter, this.ride, this.rim, this.cowbell, this.output];
    this.unregister = audioEngine.register({ releaseAll: () => this.chokeAll() });
  }

  /** Trigger a voice now (live) or at an audio-clock time (sequencer). */
  trigger(voice: DrumVoiceId, velocity = 0.9, time?: number) {
    const t = time ?? Tone.immediate();
    const v = Math.max(0.05, Math.min(1, velocity));
    switch (voice) {
      case 'kick':
        this.kick.triggerAttackRelease('C1', 0.4, t, v);
        break;
      case 'snare':
        this.snareBody.triggerAttackRelease('A2', 0.1, t, v);
        this.snareNoise.triggerAttackRelease(0.16, t, v);
        break;
      case 'clap':
        // three quick bursts emulate a hand clap
        [0, 0.011, 0.023].forEach((d, i) => this.clapNoise.triggerAttackRelease(i < 2 ? 0.01 : 0.15, t + d, v));
        break;
      case 'hihat':
        this.openHat.triggerRelease(t); // choke open hat
        this.hat.triggerAttackRelease(0.04, t, v);
        break;
      case 'openhat':
        this.openHat.triggerAttackRelease(0.3, t, v);
        break;
      case 'tom-high':
        this.toms.triggerAttackRelease('G2', 0.4, t, v);
        break;
      case 'tom-mid':
        this.toms.triggerAttackRelease('D2', 0.45, t, v);
        break;
      case 'tom-low':
        this.toms.triggerAttackRelease('A1', 0.5, t, v);
        break;
      case 'crash':
        this.crash.triggerAttackRelease(1.4, t, v);
        break;
      case 'ride':
        this.ride.triggerAttackRelease('C5', 0.8, t, v * 0.7);
        break;
      case 'rim':
        this.rim.triggerAttackRelease('E4', 0.04, t, v);
        break;
      case 'cowbell':
        this.cowbell.triggerAttackRelease('A5', 0.25, t, v);
        break;
    }
    if (time === undefined) audioEngine.markActivity('drums');
  }

  setVolume(db: number) {
    this.output.volume.rampTo(db, 0.03);
  }

  chokeAll() {
    const t = Tone.immediate();
    this.openHat.triggerRelease(t);
    this.crash.triggerRelease(t);
  }

  dispose() {
    this.unregister();
    window.setTimeout(() => this.nodes.forEach((n) => n.dispose()), 800);
  }
}

/**
 * Public drum kit. Builds the synthesized voices only when Web Audio is
 * available (and construction succeeds); otherwise it is a silent no-op so
 * pages using it keep working in browsers without audio support.
 */
export class DrumKit {
  private voices: DrumVoices | null = null;

  constructor() {
    if (!audioEngine.supported) return;
    try {
      this.voices = new DrumVoices();
    } catch (e) {
      console.warn('[audio] drum kit unavailable', e);
    }
  }

  /** false when no sound can be produced */
  get available() {
    return this.voices !== null;
  }

  trigger(voice: DrumVoiceId, velocity = 0.9, time?: number) {
    this.voices?.trigger(voice, velocity, time);
  }

  setVolume(db: number) {
    this.voices?.setVolume(db);
  }

  chokeAll() {
    this.voices?.chokeAll();
  }

  dispose() {
    this.voices?.dispose();
    this.voices = null;
  }
}
