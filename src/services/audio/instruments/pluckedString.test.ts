import { PitchDetector } from 'pitchy';
import { describe, expect, it } from 'vitest';
import { lyreStrings } from '@/utils/music/lyre';
import { midiToFreq } from '@/utils/music/notes';
import { VIOLIN_OPEN } from '@/utils/music/violin';
import { renderPluck } from './pluckedString';
import { PLUCK_MODELS } from './presets';

const SR = 44100;
const { model } = PLUCK_MODELS.lyre;
const rms = (d: Float32Array, at: number, len = 4096) => Math.sqrt(d.subarray(at, at + len).reduce((s, v) => s + v * v, 0) / len);

describe('lyre string model', () => {
  it('is in tune across the largest lyre (the tuner plays it as a reference)', () => {
    const det = PitchDetector.forFloat32Array(4096);
    for (const { midi, name } of lyreStrings('24')) {
      const d = renderPluck(midiToFreq(midi), SR, { ...model, duration: 1 }, midi);
      const [f] = det.findPitch(d.slice(8192, 8192 + 4096), SR);
      expect(Math.abs(1200 * Math.log2(f / midiToFreq(midi))), `${name}: ${f.toFixed(1)} Hz`).toBeLessThan(5);
    }
  });

  it('rings for a second on every string, and has faded before the buffer ends (no audible cut-off)', () => {
    for (const { midi, name } of lyreStrings('16')) {
      const d = renderPluck(midiToFreq(midi), SR, model, midi);
      const start = rms(d, 2000);
      expect(rms(d, SR) / start, name).toBeGreaterThan(0.03);
      expect(rms(d, Math.floor(SR * 4.2)) / start, name).toBeLessThan(0.01);
    }
  });
});

describe('violin pizzicato model', () => {
  const pizz = PLUCK_MODELS['violin-pizz'].model;

  it('is in tune on every string up to 3rd position', () => {
    const det = PitchDetector.forFloat32Array(4096);
    for (const open of VIOLIN_OPEN) {
      for (const midi of [open, open + 2, open + 7, open + 11]) {
        const d = renderPluck(midiToFreq(midi), SR, pizz, midi);
        const [f] = det.findPitch(d.slice(4096, 8192), SR);
        expect(Math.abs(1200 * Math.log2(f / midiToFreq(midi))), `${midi}: ${f.toFixed(1)} Hz`).toBeLessThan(6);
      }
    }
  });
});
