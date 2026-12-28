import * as Tone from 'tone';
import { audioEngine } from './AudioEngine';
import { tr } from '@/i18n';

export type ClickSound = 'woodblock' | 'beep' | 'hihat' | 'cowbell';

export const CLICK_SOUNDS: { id: ClickSound; name: string }[] = [
  { id: 'woodblock', name: tr('Woodblock') },
  { id: 'beep', name: tr('Digital beep') },
  { id: 'hihat', name: tr('Hi-hat') },
  { id: 'cowbell', name: tr('Cowbell') },
];

export type ClickLevel = 'accent' | 'beat' | 'sub';

/**
 * Metronome click generator. Uses short buffer sources so many overlapping
 * clicks can be scheduled precisely on the audio clock.
 */
export class ClickVoice {
  /** null when Web Audio is unavailable — the voice is then a silent no-op */
  readonly output: Tone.Volume | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private unregister: () => void;

  constructor(public sound: ClickSound = 'woodblock') {
    this.unregister = audioEngine.register({ releaseAll: () => undefined });
    if (!audioEngine.supported) return;
    try {
      const out = new Tone.Volume(-4);
      out.connect(audioEngine.master);
      this.output = out;
    } catch (e) {
      console.warn('[audio] metronome click unavailable', e);
    }
  }

  setVolume(db: number) {
    this.output?.volume.rampTo(db, 0.03);
  }

  /** Schedule one click on the audio clock. */
  click(time: number, level: ClickLevel = 'beat') {
    const out = this.output;
    if (!out) return;
    const buf = this.getBuffer(this.sound, level);
    const ctx = Tone.getContext().rawContext as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = level === 'accent' ? 1 : level === 'beat' ? 0.7 : 0.38;
    src.connect(g);
    Tone.connect(g, out);
    src.start(Math.max(time, ctx.currentTime));
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
  }

  private getBuffer(sound: ClickSound, level: ClickLevel): AudioBuffer {
    const key = `${sound}:${level}`;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const ctx = Tone.getContext().rawContext as BaseAudioContext;
    const sr = ctx.sampleRate;
    const dur = sound === 'cowbell' ? 0.25 : 0.08;
    const n = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const hi = level === 'accent';
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      switch (sound) {
        case 'woodblock': {
          const f = hi ? 1650 : level === 'beat' ? 1200 : 1000;
          d[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 90) + 0.4 * Math.sin(2 * Math.PI * f * 2.7 * t) * Math.exp(-t * 160);
          break;
        }
        case 'beep': {
          const f = hi ? 1760 : level === 'beat' ? 880 : 660;
          const env = t < 0.002 ? t / 0.002 : Math.exp(-(t - 0.002) * 60);
          d[i] = Math.sin(2 * Math.PI * f * t) * env;
          break;
        }
        case 'hihat': {
          d[i] = rand() * Math.exp(-t * (hi ? 45 : 70));
          break;
        }
        case 'cowbell': {
          const f1 = hi ? 800 : 560;
          const sq = (f: number) => (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1);
          d[i] = 0.5 * (sq(f1) + sq(f1 * 1.48)) * Math.exp(-t * 18) * 0.6;
          break;
        }
      }
    }
    if (sound === 'hihat') {
      // crude highpass for hats
      let prev = 0;
      let prevIn = 0;
      for (let i = 0; i < n; i++) {
        const x = d[i];
        prev = 0.85 * (prev + x - prevIn);
        prevIn = x;
        d[i] = prev;
      }
    }
    this.buffers.set(key, buf);
    return buf;
  }

  dispose() {
    this.unregister();
    window.setTimeout(() => this.output?.dispose(), 500);
  }
}
