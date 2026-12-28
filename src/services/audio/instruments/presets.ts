import * as Tone from 'tone';
import { Instrument } from './Instrument';
import { audioEngine, AudioUnsupportedError } from '../AudioEngine';
import { renderPluckSet, type PluckModel } from './pluckedString';
import { tr } from '@/i18n';

export type InstrumentPresetId =
  | 'grand-piano'
  | 'electric-piano'
  | 'organ'
  | 'synth'
  | 'strings'
  | 'acoustic-guitar'
  | 'electric-guitar'
  | 'nylon-guitar'
  | 'bass-guitar'
  | 'ukulele'
  | 'lyre'
  | 'violin'
  | 'violin-pizz';

export interface PresetMeta {
  id: InstrumentPresetId;
  name: string;
  /** honest description of how the sound is produced */
  engine: string;
}

export const KEYBOARD_PRESETS: PresetMeta[] = [
  { id: 'grand-piano', name: tr('Grand Piano'), engine: tr('Sampled (Salamander Grand, CC-BY)') },
  { id: 'electric-piano', name: tr('Electric Piano'), engine: tr('FM synthesis') },
  { id: 'organ', name: tr('Organ'), engine: tr('Additive drawbar synthesis') },
  { id: 'synth', name: tr('Synth'), engine: tr('Subtractive (saw + filter)') },
  { id: 'strings', name: tr('Strings'), engine: tr('Detuned saw ensemble') },
];

export const PRESET_META: Record<InstrumentPresetId, PresetMeta> = {
  ...Object.fromEntries(KEYBOARD_PRESETS.map((p) => [p.id, p])),
  'acoustic-guitar': { id: 'acoustic-guitar', name: tr('Acoustic Guitar'), engine: tr('Karplus–Strong physical model') },
  'electric-guitar': { id: 'electric-guitar', name: tr('Clean Electric'), engine: tr('Karplus–Strong physical model') },
  'nylon-guitar': { id: 'nylon-guitar', name: tr('Nylon Guitar (sampled)'), engine: tr('Sampled (Univ. of Iowa MIS classical guitar, via tonejs-instruments, CC-BY)') },
  'bass-guitar': { id: 'bass-guitar', name: tr('Electric Bass'), engine: tr('Karplus–Strong physical model') },
  ukulele: { id: 'ukulele', name: tr('Ukulele'), engine: tr('Karplus–Strong physical model') },
  lyre: { id: 'lyre', name: tr('Lyre Harp'), engine: tr('Karplus–Strong physical model') },
  violin: { id: 'violin', name: tr('Violin (sampled)'), engine: tr('Sampled (VSCO 2 CE violin, via tonejs-instruments, CC-BY)') },
  'violin-pizz': { id: 'violin-pizz', name: tr('Violin pizzicato'), engine: tr('Karplus–Strong physical model') },
} as Record<InstrumentPresetId, PresetMeta>;

const PIANO_SAMPLE_NOTES = (() => {
  const names = ['A0'];
  for (let o = 1; o <= 7; o++) names.push(`C${o}`, `D#${o}`, `F#${o}`, `A${o}`);
  names.push('C8');
  return names;
})();

function pianoUrls(): Record<string, string> {
  return Object.fromEntries(PIANO_SAMPLE_NOTES.map((n) => [n, `${n.replace('#', 's')}.mp3`]));
}

function fallbackKeys(): Tone.PolySynth {
  return new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 2,
    modulationIndex: 3,
    oscillator: { type: 'sine' },
    modulation: { type: 'triangle' },
    envelope: { attack: 0.002, decay: 1.2, sustain: 0.15, release: 1.0 },
    modulationEnvelope: { attack: 0.002, decay: 0.6, sustain: 0.1, release: 0.6 },
    volume: -10,
  });
}

/** Recorded nylon-guitar notes (one every minor third, E2–D5). */
const NYLON_SAMPLE_NOTES = ['E2', 'G2', 'A#2', 'C#3', 'E3', 'G3', 'A#3', 'C#4', 'E4', 'G4', 'A#4', 'C#5', 'D5'];

/** Recorded violin bow strokes, G3–C7 (8 s each — a held note ends with its stroke). */
const VIOLIN_SAMPLE_NOTES = ['G3', 'A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5', 'A5', 'C6', 'E6', 'G6', 'C7'];

export const PLUCK_MODELS: Record<string, { model: PluckModel; range: [number, number]; filter: number; send: number; volume: number }> = {
  'acoustic-guitar': { model: { brightness: 0.75, sustain: 0.996, pickPosition: 0.18, duration: 3.2, damping: 0.08 }, range: [38, 90], filter: 5200, send: 0.18, volume: -2 },
  'electric-guitar': { model: { brightness: 0.6, sustain: 0.998, pickPosition: 0.12, duration: 3.6, damping: 0.15 }, range: [38, 90], filter: 3600, send: 0.12, volume: -2 },
  'nylon-guitar': { model: { brightness: 0.45, sustain: 0.995, pickPosition: 0.22, duration: 3.0, damping: 0.22 }, range: [38, 90], filter: 3200, send: 0.2, volume: 0 },
  'bass-guitar': { model: { brightness: 0.35, sustain: 0.998, pickPosition: 0.15, duration: 3.6, damping: 0.3 }, range: [22, 70], filter: 1800, send: 0.04, volume: 2 },
  ukulele: { model: { brightness: 0.7, sustain: 0.993, pickPosition: 0.2, duration: 2.0, damping: 0.12 }, range: [52, 93], filter: 5600, send: 0.18, volume: -2 },
  // steel strings plucked near the middle, no frets or hand damping: long ring. Range covers scores beyond the lyre itself.
  lyre: { model: { brightness: 0.55, sustain: 0.9999, ring: 4.5, pickPosition: 0.4, duration: 4.5, damping: 0.02 }, range: [36, 96], filter: 6500, send: 0.28, volume: -3 },
  // a stopped, plucked violin string dies away quickly
  'violin-pizz': { model: { brightness: 0.5, sustain: 0.995, ring: 1.1, pickPosition: 0.25, duration: 1.4, damping: 0.1 }, range: [55, 97], filter: 4200, send: 0.2, volume: -1 },
};

/**
 * Create a playable instrument. Must be called after the audio engine has a
 * context (it's fine to call before `start()`; sound starts after the gesture).
 */
export function createInstrument(id: InstrumentPresetId): Instrument {
  // no Web Audio: fail fast with a typed error the UI treats as "no sound", not a crash
  if (!audioEngine.supported) throw new AudioUnsupportedError();
  const meta = PRESET_META[id];
  switch (id) {
    case 'grand-piano': {
      let resolveLoad!: () => void;
      let rejectLoad!: (e: unknown) => void;
      const loaded = new Promise<void>((res, rej) => {
        resolveLoad = res;
        rejectLoad = rej;
      });
      const sampler = new Tone.Sampler({
        urls: pianoUrls(),
        baseUrl: '/samples/piano/',
        release: 1.1,
        attack: 0,
        onload: () => resolveLoad(),
        onerror: (e) => rejectLoad(e),
      });
      return new Instrument({ id, name: meta.name, source: sampler, fallback: fallbackKeys(), loaded, reverbSend: 0.12, maxPolyphony: 40 });
    }
    case 'electric-piano': {
      const synth = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3.01,
        modulationIndex: 10,
        oscillator: { type: 'sine' },
        modulation: { type: 'sine' },
        envelope: { attack: 0.001, decay: 1.6, sustain: 0.2, release: 0.9 },
        modulationEnvelope: { attack: 0.002, decay: 0.35, sustain: 0.05, release: 0.5 },
        volume: -12,
      });
      const tremolo = new Tone.Tremolo({ frequency: 4.5, depth: 0.25, spread: 120 }).start();
      const chorus = new Tone.Chorus({ frequency: 1.2, delayTime: 3, depth: 0.35, wet: 0.35 }).start();
      return new Instrument({ id, name: meta.name, source: synth, chain: [tremolo, chorus], reverbSend: 0.12 });
    }
    case 'organ': {
      const synth = new Tone.PolySynth(Tone.Synth, {
        // drawbar-like additive partials (16' 8' 5⅓' 4' 2⅔' 2')
        oscillator: { type: 'custom', partials: [1, 0.75, 0.55, 0.45, 0.2, 0.25, 0, 0.12] },
        envelope: { attack: 0.012, decay: 0.05, sustain: 1, release: 0.08 },
        volume: -16,
      });
      const vibrato = new Tone.Vibrato({ frequency: 6.2, depth: 0.06 });
      const chorus = new Tone.Chorus({ frequency: 0.8, delayTime: 2.5, depth: 0.3, wet: 0.3 }).start();
      return new Instrument({ id, name: meta.name, source: synth, chain: [vibrato, chorus], reverbSend: 0.15 });
    }
    case 'synth': {
      const synth = new Tone.PolySynth(Tone.MonoSynth, {
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 2, rolloff: -24 },
        filterEnvelope: { attack: 0.005, decay: 0.4, sustain: 0.35, release: 0.6, baseFrequency: 300, octaves: 3.5 },
        envelope: { attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.5 },
        volume: -18,
      });
      const delay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.22, wet: 0.15 });
      return new Instrument({ id, name: meta.name, source: synth, chain: [delay], reverbSend: 0.1 });
    }
    case 'strings': {
      const synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 24 },
        envelope: { attack: 0.35, decay: 0.3, sustain: 0.85, release: 1.4 },
        volume: -22,
      });
      const filter = new Tone.Filter({ type: 'lowpass', frequency: 2600, Q: 0.5 });
      const vibrato = new Tone.Vibrato({ frequency: 5, depth: 0.04 });
      return new Instrument({ id, name: meta.name, source: synth, chain: [filter, vibrato], reverbSend: 0.35 });
    }
    case 'nylon-guitar': {
      // real recordings, with the physical model as fallback while loading / if unavailable
      const cfg = PLUCK_MODELS[id];
      let resolveLoad!: () => void;
      let rejectLoad!: (e: unknown) => void;
      const loaded = new Promise<void>((res, rej) => {
        resolveLoad = res;
        rejectLoad = rej;
      });
      const sampler = new Tone.Sampler({
        urls: Object.fromEntries(NYLON_SAMPLE_NOTES.map((n) => [n, `${n.replace('#', 's')}.mp3`])),
        baseUrl: '/samples/guitar-nylon/',
        release: 0.6,
        attack: 0,
        volume: -2,
        onload: () => resolveLoad(),
        onerror: (e) => rejectLoad(e),
      });
      const fallback = new Tone.Sampler({ urls: renderPluckSet(cfg.range[0], cfg.range[1], cfg.model, 3), release: 0.35, attack: 0, volume: cfg.volume });
      return new Instrument({ id, name: meta.name, source: sampler, fallback, loaded, reverbSend: 0.16, maxPolyphony: 16 });
    }
    case 'violin': {
      let resolveLoad!: () => void;
      let rejectLoad!: (e: unknown) => void;
      const loaded = new Promise<void>((res, rej) => {
        resolveLoad = res;
        rejectLoad = rej;
      });
      const sampler = new Tone.Sampler({
        urls: Object.fromEntries(VIOLIN_SAMPLE_NOTES.map((n) => [n, `${n}.mp3`])),
        baseUrl: '/samples/violin/',
        release: 0.25,
        attack: 0,
        volume: 0,
        onload: () => resolveLoad(),
        onerror: (e) => rejectLoad(e),
      });
      const fallback = new Tone.PolySynth(Tone.MonoSynth, {
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 1, rolloff: -12 },
        filterEnvelope: { attack: 0.08, decay: 0.2, sustain: 0.8, release: 0.3, baseFrequency: 700, octaves: 2 },
        envelope: { attack: 0.07, decay: 0.1, sustain: 0.85, release: 0.2 },
        volume: -20,
      });
      return new Instrument({ id, name: meta.name, source: sampler, fallback, loaded, reverbSend: 0.25, maxPolyphony: 4 });
    }
    case 'lyre': {
      const cfg = PLUCK_MODELS[id];
      const sampler = new Tone.Sampler({ urls: renderPluckSet(cfg.range[0], cfg.range[1], cfg.model, 3), release: 0.9, attack: 0, volume: cfg.volume });
      const body = new Tone.Filter({ type: 'lowpass', frequency: cfg.filter, Q: 0.4 });
      // every string may ring at once on the largest (24-string) lyre
      return new Instrument({ id, name: meta.name, source: sampler, chain: [body], reverbSend: cfg.send, maxPolyphony: 24 });
    }
    case 'acoustic-guitar':
    case 'electric-guitar':
    case 'bass-guitar':
    case 'ukulele':
    case 'violin-pizz': {
      const cfg = PLUCK_MODELS[id];
      const buffers = renderPluckSet(cfg.range[0], cfg.range[1], cfg.model, 3);
      const sampler = new Tone.Sampler({ urls: buffers, release: 0.35, attack: 0, volume: cfg.volume });
      const body = new Tone.Filter({ type: 'lowpass', frequency: cfg.filter, Q: 0.4 });
      const eq = new Tone.EQ3({ low: id === 'bass-guitar' ? 2 : 1, mid: 0, high: id === 'electric-guitar' ? -2 : 0 });
      const chain: Tone.ToneAudioNode[] = [body, eq];
      if (id === 'electric-guitar') chain.push(new Tone.Chorus({ frequency: 0.6, delayTime: 3, depth: 0.2, wet: 0.2 }).start());
      return new Instrument({ id, name: meta.name, source: sampler, chain, reverbSend: cfg.send, maxPolyphony: 12 });
    }
  }
}
