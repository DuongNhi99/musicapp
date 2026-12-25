import * as Tone from 'tone';

export interface PluckModel {
  /** 0..1 — lower = darker attack (more low-passed excitation) */
  brightness: number;
  /** per-period loss factor (0.99..0.9999); higher = longer sustain */
  sustain: number;
  /** pluck position along the string (0..0.5); creates comb-filter timbre */
  pickPosition: number;
  /** seconds rendered per sample */
  duration: number;
  /** extra lowpass of the loop filter (0 = plain 2-point average) */
  damping: number;
  /**
   * seconds for the fundamental to fall by 60 dB. When set, the loss is solved per pitch (instead of
   * the fixed per-period `sustain`), so low strings fade out by the end of the buffer and high ones still ring.
   */
  ring?: number;
}

/** Per-period gain that makes the fundamental decay by 60 dB in `ring` seconds, given what the loop filters already remove. */
function ringLoss(freq: number, sampleRate: number, damping: number, frac: number, ring: number): number {
  const w = (2 * Math.PI * freq) / sampleRate;
  const average = Math.cos(w / 2);
  const interpolation = Math.sqrt(1 - 2 * frac * (1 - frac) * (1 - Math.cos(w)));
  const onePole = (1 - damping) / Math.sqrt(1 - 2 * damping * Math.cos(w) + damping * damping);
  // above 1 the loop would grow at low frequencies
  return Math.min(0.9999, Math.pow(10, -3 / (ring * freq)) / (average * interpolation * onePole));
}

/**
 * Extended Karplus–Strong plucked-string synthesis. Renders one AudioBuffer
 * per reference pitch; Tone.Sampler then repitches between them. Pitch is
 * kept accurate with fractional (linear-interpolated) delay so tuned notes
 * really land on the right frequency.
 */
export function renderPluck(freq: number, sampleRate: number, model: PluckModel, seed = 1): Float32Array {
  const n = Math.floor(model.duration * sampleRate);
  const out = new Float32Array(n);
  // loop delay compensated for the half-sample delay of the averaging filter
  // (2-point average adds 0.5 samples; the one-pole damping adds ≈ d/(1-d) samples at low freq)
  const period = sampleRate / freq - 0.5 - model.damping / (1 - model.damping);
  const L = Math.max(2, Math.floor(period));
  const frac = period - L;
  const loss = model.ring ? ringLoss(freq, sampleRate, model.damping, frac, model.ring) : model.sustain;
  // excitation: filtered noise burst with pick-position comb
  let rng = seed * 9301 + 49297;
  const rand = () => {
    rng = (rng * 9301 + 49297) % 233280;
    return rng / 233280 - 0.5;
  };
  const excite = new Float32Array(L + 2);
  let lp = 0;
  const a = 0.15 + model.brightness * 0.85;
  for (let i = 0; i < excite.length; i++) {
    lp += a * (rand() * 2 - lp);
    excite[i] = lp;
  }
  const pick = Math.max(1, Math.floor(L * model.pickPosition));
  for (let i = excite.length - 1; i >= pick; i--) excite[i] -= excite[i - pick];
  // remove DC
  const mean = excite.reduce((s, v) => s + v, 0) / excite.length;
  for (let i = 0; i < excite.length; i++) excite[i] -= mean;

  const buf = new Float32Array(n + L + 3);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const x = i < excite.length ? excite[i] : 0;
    const d0 = i - L >= 0 ? buf[i - L] : 0;
    const d1 = i - L - 1 >= 0 ? buf[i - L - 1] : 0;
    // linear interpolation of the fractional delay
    const delayed = d0 * (1 - frac) + d1 * frac;
    const d2 = i - L - 2 >= 0 ? buf[i - L - 2] : 0;
    const delayedPrev = d1 * (1 - frac) + d2 * frac;
    let y = 0.5 * (delayed + delayedPrev);
    // optional one-pole damping in the loop
    y = prev + (1 - model.damping) * (y - prev);
    prev = y;
    buf[i] = x + loss * y;
    out[i] = buf[i];
  }
  // normalise + gentle fade-out at the end of the rendered sample
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = peak > 0 ? 0.8 / peak : 1;
  const fade = Math.floor(sampleRate * 0.15);
  for (let i = 0; i < n; i++) {
    out[i] *= g;
    if (i > n - fade) out[i] *= (n - i) / fade;
  }
  return out;
}

/** Build a Tone.Sampler-compatible map of rendered buffers, every `step` semitones. */
export function renderPluckSet(lowMidi: number, highMidi: number, model: PluckModel, step = 3): Record<number, Tone.ToneAudioBuffer> {
  const ctx = Tone.getContext().rawContext as BaseAudioContext;
  const sr = ctx.sampleRate;
  const map: Record<number, Tone.ToneAudioBuffer> = {};
  for (let m = lowMidi; m <= highMidi; m += step) {
    const f = 440 * Math.pow(2, (m - 69) / 12);
    const data = renderPluck(f, sr, { ...model, duration: model.duration * (m < 50 ? 1.3 : 1) }, m);
    const ab = ctx.createBuffer(1, data.length, sr);
    ab.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    map[m] = new Tone.ToneAudioBuffer(ab as AudioBuffer);
  }
  return map;
}
