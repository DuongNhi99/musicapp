#!/usr/bin/env node
/**
 * MUSORA demo backing-track generator.
 *
 * Every track in the demo library is an ORIGINAL composition written in this
 * file and synthesised here from scratch (no samples, no third-party audio):
 * drums from noise/sine envelopes, bass from additive partials, keys from FM /
 * additive / organ models, guitars from Karplus–Strong plucks or distorted saws,
 * plus a small Freeverb-style reverb and one-pole filters.
 *
 * Because we compose the music, the metadata is exact: BPM, key, time
 * signature, bar count, chord timeline and downbeat offset all come from the
 * same data that drives the renderer.
 *
 * Output:
 *   public/audio/tracks/<id>/mix.mp3              full mix (all tracks)
 *   public/audio/tracks/<id>/<stem>.mp3           isolated stems (only tracks with `exportStems`)
 *   src/data/backing-tracks/tracks.generated.ts   metadata consumed by the app
 *
 * Every file of a track has the same sample length and alignment; mix.mp3 is
 * exactly the sum of the stems (same gain), before MP3 encoding.
 *
 * Loops: each track is rendered with a few seconds of tail which is then
 * folded back onto the start, so tracks loop seamlessly (reverb tails and
 * ringing notes from the last bar continue into bar 1).
 *
 * MP3 encoder delay: encoders/decoders add ~1100 samples of leading delay that
 * browsers may or may not trim. We store the exact onset time of the first
 * strong transient (`onsetSec`) of every file; the app measures the same
 * onset in the decoded buffer and compensates the difference, keeping the
 * beat grid, chord timeline and stems sample-aligned on any browser.
 *
 * Run: node scripts/generate-backing-tracks.mjs
 */
import { Mp3Encoder } from '@breezystack/lamejs';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_AUDIO = join(ROOT, 'public', 'audio', 'tracks');
const OUT_META = join(ROOT, 'src', 'data', 'backing-tracks', 'tracks.generated.ts');

const SR = 44100;
const TAIL_SEC = 3;
const MIX_KBPS = 96;
const STEM_KBPS = 96;
const TWO_PI = Math.PI * 2;
const ONSET_WINDOW_SEC = 0.4;
const ONSET_THRESHOLD = 0.3;
const LICENSE = 'Original — composed & generated for MUSORA. CC0 1.0 (public domain dedication)';

/* ------------------------------------------------------------------ */
/* deterministic randomness                                            */
/* ------------------------------------------------------------------ */

let R = mulberry32(1);
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const noise = () => R() * 2 - 1;
const rr = (lo, hi) => lo + (hi - lo) * R();

/* ------------------------------------------------------------------ */
/* theory                                                              */
/* ------------------------------------------------------------------ */

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUAL = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7, 12],
  6: [0, 4, 7, 9],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  9: [0, 4, 7, 10, 14],
  13: [0, 4, 10, 14, 21],
  m7b5: [0, 3, 6, 10],
  '7b9': [0, 4, 7, 10, 13],
  '7#9': [0, 4, 7, 10, 15],
};
function chordInfo(sym) {
  const m = /^([A-G](?:#|b)?)(.*)$/.exec(sym);
  if (!m || !(m[2] in QUAL)) throw new Error(`Unknown chord ${sym}`);
  return { root: PC[m[1]], iv: QUAL[m[2]] };
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
/** Lowest MIDI note >= lo with the chord's root pitch class. */
function rootMidi(sym, lo) {
  const { root } = chordInfo(sym);
  return lo + ((((root - lo) % 12) + 12) % 12);
}
/** Nearest MIDI note to `near` with pitch class pc (within [lo, hi]). */
function nearestPc(pc, near, lo = 0, hi = 127) {
  let best = -1;
  for (let m = lo; m <= hi; m++) if (((m % 12) + 12) % 12 === pc && (best < 0 || Math.abs(m - near) < Math.abs(best - near))) best = m;
  return best;
}

/** Voice-leading chord voicer: picks the inversion closest to the previous voicing / centre. */
function makeVoicer(center, { rootless = false, maxNotes = 5 } = {}) {
  let prev = null;
  return (sym) => {
    const { root, iv } = chordInfo(sym);
    let ivs = rootless && iv.length > 3 ? iv.filter((x) => x !== 0) : iv;
    ivs = ivs.slice(0, maxNotes);
    const pcs = [...new Set(ivs.map((x) => (root + x) % 12))];
    let best = null;
    let bestScore = Infinity;
    for (let r = 0; r < pcs.length; r++) {
      const order = [...pcs.slice(r), ...pcs.slice(0, r)];
      for (const startOct of [-1, 0, 1]) {
        const notes = [];
        let n = nearestPc(order[0], center - 6 + startOct * 12);
        notes.push(n);
        for (let i = 1; i < order.length; i++) {
          n = n + 1;
          while (((n % 12) + 12) % 12 !== order[i]) n++;
          notes.push(n);
        }
        const mean = notes.reduce((a, b) => a + b, 0) / notes.length;
        let score = Math.abs(mean - center) * 0.6 + (notes[notes.length - 1] - notes[0] > 16 ? 6 : 0);
        if (prev) {
          const k = Math.min(prev.length, notes.length);
          for (let i = 0; i < k; i++) score += Math.abs(notes[i] - prev[i]) * 0.5;
        }
        if (score < bestScore) {
          bestScore = score;
          best = notes;
        }
      }
    }
    prev = best;
    return best;
  };
}

/* ------------------------------------------------------------------ */
/* timeline                                                            */
/* ------------------------------------------------------------------ */

function makeTimeline({ bpm, beatsPerBar, swing = 0.5, swing16 = 0.5, humanize = 0.003 }) {
  const beat = 60 / bpm;
  const sw = (b) => {
    const i = Math.floor(b);
    let f = b - i;
    if (swing !== 0.5) {
      f = f < 0.5 ? (f / 0.5) * swing : swing + ((f - 0.5) / 0.5) * (1 - swing);
    } else if (swing16 !== 0.5) {
      const h = Math.floor(f * 2) / 2;
      let g = (f - h) * 2;
      g = g < 0.5 ? (g / 0.5) * swing16 : swing16 + ((g - 0.5) / 0.5) * (1 - swing16);
      f = h + g / 2;
    }
    return i + f;
  };
  return {
    beat,
    bar: beat * beatsPerBar,
    /** seconds for (bar, beat) — beat in quarter notes, swing applied, tiny humanisation (never on bar 1 beat 1). */
    at(bar, b = 0, opts = {}) {
      const pos = bar * beatsPerBar + (opts.straight ? b : sw(b));
      const h = opts.exact || (bar === 0 && b === 0) ? 0 : (R() * 2 - 1) * humanize;
      return pos * beat + h;
    },
  };
}

/* ------------------------------------------------------------------ */
/* rendering primitives                                                */
/* ------------------------------------------------------------------ */

function render(buf, t, durSec, fn) {
  const s0 = Math.round(t * SR);
  const n = Math.ceil(durSec * SR);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= buf.length) break;
    buf[idx] += fn(i / SR);
  }
}
const relEnv = (tt, dur, rel) => (tt < dur ? 1 : Math.max(0, 1 - (tt - dur) / rel));
const atk = (tt, a) => (tt < a ? tt / a : 1);

/* --------------------------- drums -------------------------------- */

function kick(b, t, v = 1, { f0 = 125, f1 = 46, decay = 7.5 } = {}) {
  let ph = 0;
  render(b, t, 0.55, (tt) => {
    const f = f1 + (f0 - f1) * Math.exp(-tt * 32);
    ph += (TWO_PI * f) / SR;
    return v * (Math.sin(ph) * Math.exp(-tt * decay) * atk(tt, 0.0008) + Math.exp(-tt * 260) * 0.22 * Math.sin(ph * 4.3));
  });
}
function snare(b, t, v = 1, { tone = 185, decay = 17, snappy = 1 } = {}) {
  let prev = 0;
  let lp = 0;
  render(b, t, 0.4, (tt) => {
    const n = noise();
    const hp = n - prev;
    prev = n;
    lp += (hp - lp) * 0.55;
    const body = Math.sin(TWO_PI * tone * tt) * Math.exp(-tt * 26) * 0.55 + Math.sin(TWO_PI * tone * 1.62 * tt) * Math.exp(-tt * 34) * 0.22;
    return v * atk(tt, 0.0008) * (body + lp * Math.exp(-tt * decay) * 0.75 * snappy);
  });
}
function hat(b, t, v = 1, open = false) {
  let p1 = 0;
  let p2 = 0;
  const d = open ? 7 : 55;
  render(b, t, open ? 0.55 : 0.13, (tt) => {
    const n = noise();
    const h1 = n - p1;
    p1 = n;
    const h2 = h1 - p2;
    p2 = h1;
    const metal = Math.sign(Math.sin(TWO_PI * 3520 * tt)) * 0.15 + Math.sign(Math.sin(TWO_PI * 5410 * tt)) * 0.12;
    return v * 0.26 * (h2 + metal * 0.35) * Math.exp(-tt * d) * atk(tt, 0.0006);
  });
}
function ride(b, t, v = 1) {
  const fs = [523, 1187, 1723, 2861, 3951, 5127];
  let p1 = 0;
  let p2 = 0;
  render(b, t, 1.3, (tt) => {
    let s = 0;
    for (let k = 0; k < fs.length; k++) s += Math.sin(TWO_PI * fs[k] * tt + k) / (k + 1.5);
    const n = noise();
    const h1 = n - p1;
    p1 = n;
    const h2 = h1 - p2;
    p2 = h1;
    return v * (0.08 * s * Math.exp(-tt * 3.2) + 0.1 * h2 * Math.exp(-tt * 4.5) + 0.14 * h2 * Math.exp(-tt * 70));
  });
}
function crash(b, t, v = 1) {
  const fs = [431, 977, 1499, 2333, 3511, 4790];
  let p1 = 0;
  let p2 = 0;
  render(b, t, 2.6, (tt) => {
    let s = 0;
    for (let k = 0; k < fs.length; k++) s += Math.sin(TWO_PI * fs[k] * tt + k * 2) / (k + 2);
    const n = noise();
    const h1 = n - p1;
    p1 = n;
    const h2 = h1 - p2;
    p2 = h1;
    return v * atk(tt, 0.002) * (0.22 * h2 * Math.exp(-tt * 1.8) + 0.05 * s * Math.exp(-tt * 2.5));
  });
}
function tom(b, t, v = 1, f = 120) {
  let ph = 0;
  render(b, t, 0.6, (tt) => {
    const fr = f * (1 + 0.5 * Math.exp(-tt * 25));
    ph += (TWO_PI * fr) / SR;
    return v * 0.8 * Math.sin(ph) * Math.exp(-tt * 7) * atk(tt, 0.001) + v * 0.1 * noise() * Math.exp(-tt * 60);
  });
}
function rim(b, t, v = 1) {
  render(b, t, 0.12, (tt) => v * (Math.sin(TWO_PI * 1750 * tt) * Math.exp(-tt * 150) * 0.45 + Math.sin(TWO_PI * 520 * tt) * Math.exp(-tt * 90) * 0.4 + noise() * Math.exp(-tt * 320) * 0.25));
}
function shaker(b, t, v = 1) {
  let p = 0;
  render(b, t, 0.12, (tt) => {
    const n = noise();
    const h = n - p;
    p = n;
    const env = tt < 0.012 ? tt / 0.012 : Math.exp(-(tt - 0.012) * 48);
    return v * 0.22 * h * env;
  });
}
function brush(b, t, v = 1) {
  let lp = 0;
  render(b, t, 0.3, (tt) => {
    lp += (noise() - lp) * 0.35;
    const env = tt < 0.02 ? tt / 0.02 : Math.exp(-(tt - 0.02) * 14);
    return v * 0.35 * lp * env;
  });
}
function crackle(b, perSec = 5, level = 0.05) {
  const n = Math.floor((b.length / SR) * perSec);
  for (let i = 0; i < n; i++) {
    const t = R() * (b.length / SR);
    const a = level * rr(0.2, 1) * (R() < 0.5 ? -1 : 1);
    render(b, t, 0.004, (tt) => a * Math.exp(-tt * 2200) * noise());
  }
  // gentle hiss
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    lp += (noise() - lp) * 0.08;
    b[i] += lp * level * 0.12;
  }
}

/* --------------------------- bass --------------------------------- */

function bassNote(b, t, dur, midi, v = 1, o = {}) {
  const { harm = 6, bright = 1.2, decay = 1.4, attack = 0.004, rel = 0.05, drive = 1.3, tilt = 1.1, thump = 0 } = o;
  const f = mtof(midi);
  const H = Math.max(1, Math.min(harm, Math.floor(9000 / f)));
  const amps = [];
  for (let k = 1; k <= H; k++) amps.push(1 / Math.pow(k, tilt));
  const norm = Math.tanh(drive);
  render(b, t, dur + rel, (tt) => {
    let s = 0;
    for (let k = 1; k <= H; k++) s += amps[k - 1] * Math.exp(-tt * (k - 1) * bright) * Math.sin(TWO_PI * f * k * tt);
    const env = atk(tt, attack) * Math.exp(-tt * decay) * relEnv(tt, dur, rel);
    const th = thump ? thump * Math.sin(TWO_PI * f * 0.5 * tt) * Math.exp(-tt * 30) : 0;
    return (v * 0.5 * Math.tanh(drive * (s * env + th))) / norm;
  });
}

/* --------------------------- keys --------------------------------- */

function epiano(b, t, dur, midi, v = 1) {
  const f = mtof(midi);
  const rel = 0.2;
  const dec = 0.8 + f / 900;
  render(b, t, dur + rel, (tt) => {
    const I = (1.5 * v + 0.2) * Math.exp(-tt * 5) + 0.12;
    const c = Math.sin(TWO_PI * f * tt + Math.sin(TWO_PI * f * tt) * I);
    const tine = Math.sin(TWO_PI * f * 4 * tt) * Math.exp(-tt * 20) * 0.12 * v;
    return v * 0.2 * (c + tine) * atk(tt, 0.002) * Math.exp(-tt * dec) * relEnv(tt, dur, rel);
  });
}
function organ(b, t, dur, midi, v = 1) {
  const f = mtof(midi);
  const rel = 0.05;
  const bars = [
    [0.5, 0.35],
    [1, 1],
    [2, 0.55],
    [3, 0.3],
    [4, 0.22],
    [6, 0.08],
  ].filter(([h]) => f * h < 9000);
  render(b, t, dur + rel, (tt) => {
    let s = 0;
    for (const [h, a] of bars) s += a * Math.sin(TWO_PI * f * h * tt);
    s += 0.45 * Math.sin(TWO_PI * f * 3 * tt) * Math.exp(-tt * 11); // percussion
    s += noise() * Math.exp(-tt * 900) * 0.25; // key click
    const leslie = 0.82 + 0.18 * Math.sin(TWO_PI * 6.3 * (t + tt));
    return v * 0.09 * s * leslie * atk(tt, 0.004) * relEnv(tt, dur, rel);
  });
}
function piano(b, t, dur, midi, v = 1) {
  const f = mtof(midi);
  const B = 0.00035;
  const P = Math.max(1, Math.min(10, Math.floor(12000 / f)));
  const parts = [];
  for (let k = 1; k <= P; k++) parts.push([f * k * Math.sqrt(1 + B * k * k), (1 / Math.pow(k, 1.15)) * (k === 1 ? 1 : 0.45 + 0.55 * v), 0.45 + 0.42 * k + f / 1400]);
  const rel = 0.28;
  render(b, t, dur + rel, (tt) => {
    let s = 0;
    for (const [fk, ak, dk] of parts) s += ak * Math.exp(-tt * dk) * Math.sin(TWO_PI * fk * tt);
    s += noise() * Math.exp(-tt * 380) * 0.05;
    return v * 0.17 * s * atk(tt, 0.0015) * relEnv(tt, dur, rel);
  });
}
function pad(b, t, dur, midi, v = 1) {
  const f = mtof(midi);
  const det = [-0.006, 0, 0.0065];
  const H = Math.max(1, Math.min(8, Math.floor(7000 / f)));
  const rel = 0.9;
  const ph = det.map(() => R());
  render(b, t, dur + rel, (tt) => {
    let s = 0;
    for (let d = 0; d < det.length; d++) {
      const fd = f * (1 + det[d]);
      for (let k = 1; k <= H; k++) s += Math.sin(TWO_PI * (fd * k * tt + ph[d] * k)) / Math.pow(k, 1.6);
    }
    const a = tt < 0.45 ? tt / 0.45 : 1;
    return v * 0.045 * s * a * relEnv(tt, dur, rel);
  });
}
function powerChord(b, t, dur, midis, v = 1, { mute = false } = {}) {
  const fs = midis.map(mtof);
  let lp1 = 0;
  let lp2 = 0;
  const rel = 0.06;
  const a1 = 1 - Math.exp((-TWO_PI * 2600) / SR);
  const a2 = 1 - Math.exp((-TWO_PI * (mute ? 1400 : 3400)) / SR);
  const ph = fs.map(() => R());
  render(b, t, dur + rel, (tt) => {
    let s = 0;
    for (let i = 0; i < fs.length; i++) {
      const x = (fs[i] * tt * (1 + (i - 1) * 0.0016) + ph[i]) % 1;
      s += 2 * x - 1;
    }
    lp1 += a1 * (s - lp1);
    const env = mute ? Math.exp(-tt * 13) : 0.55 + 0.45 * Math.exp(-tt * 2.5);
    const y = Math.tanh(lp1 * env * (mute ? 3 : 5));
    lp2 += a2 * (y - lp2);
    return v * 0.2 * lp2 * atk(tt, 0.003) * relEnv(tt, dur, rel);
  });
}
/** Karplus–Strong plucked string with allpass fractional-delay tuning. */
function pluck(b, t, midi, v = 1, { dur = 2, damp = 0.996, bright = 0.6, rel = 0.07, level = 0.35 } = {}) {
  const f = mtof(midi);
  let D = SR / f - 0.5;
  let N = Math.floor(D);
  let frac = D - N;
  if (frac < 0.1) {
    N -= 1;
    frac += 1;
  }
  const C = (1 - frac) / (1 + frac);
  const line = new Float32Array(N);
  let lp = 0;
  let mean = 0;
  for (let i = 0; i < N; i++) {
    lp += bright * (noise() - lp);
    line[i] = lp;
    mean += lp;
  }
  mean /= N;
  for (let i = 0; i < N; i++) line[i] -= mean;
  let idx = 0;
  let apX = 0;
  let apY = 0;
  render(b, t, dur + rel, (tt) => {
    const cur = line[idx];
    const next = line[(idx + 1) % N];
    const y = damp * 0.5 * (cur + next);
    const ap = C * y + apX - C * apY;
    apX = y;
    apY = ap;
    line[idx] = ap;
    idx = (idx + 1) % N;
    return cur * v * level * relEnv(tt, dur, rel);
  });
}
function strum(b, t, midis, v = 1, { down = true, spread = 0.012, ...o } = {}) {
  const order = down ? midis : [...midis].reverse();
  order.forEach((m, i) => pluck(b, t + i * spread, m, v * rr(0.85, 1), o));
}

/* --------------------------- effects ------------------------------ */

function lowpass(x, fc) {
  const a = 1 - Math.exp((-TWO_PI * fc) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    y += a * (x[i] - y);
    x[i] = y;
  }
  return x;
}
function highpass(x, fc) {
  const a = 1 - Math.exp((-TWO_PI * fc) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    y += a * (x[i] - y);
    x[i] -= y;
  }
  return x;
}
function saturate(x, drive) {
  const n = Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / n;
  return x;
}
/** Mono Freeverb (8 lowpass-feedback combs + 4 allpasses). Returns dry + wet. */
function reverb(x, { wet = 0.25, room = 0.78, damp = 0.4, pre = 0.012 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const fb = room * 0.28 + 0.7;
  const d1 = damp * 0.4;
  const d2 = 1 - d1;
  const preN = Math.round(pre * SR);
  const out = new Float32Array(x.length);
  const cb = combs.map((n) => ({ buf: new Float32Array(n), i: 0, store: 0 }));
  const ab = aps.map((n) => ({ buf: new Float32Array(n), i: 0 }));
  for (let n = 0; n < x.length; n++) {
    const input = (n - preN >= 0 ? x[n - preN] : 0) * 0.015;
    let s = 0;
    for (const c of cb) {
      const o = c.buf[c.i];
      c.store = o * d2 + c.store * d1;
      c.buf[c.i] = input + c.store * fb;
      c.i = (c.i + 1) % c.buf.length;
      s += o;
    }
    for (const a of ab) {
      const bo = a.buf[a.i];
      const o = -s + bo;
      a.buf[a.i] = s + bo * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      s = o;
    }
    out[n] = x[n] + s * wet * 3;
  }
  return out;
}
function rms(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}
function peak(x) {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
}
function wrapLoop(x, N) {
  const out = x.slice(0, N);
  for (let i = N; i < x.length; i++) out[(i - N) % N] += x[i];
  return out;
}
/** Same algorithm as the app (services/backing-tracks/audioLoader.ts → detectOnsetSec). */
function onsetSec(x) {
  const W = Math.min(x.length, Math.round(ONSET_WINDOW_SEC * SR));
  let mx = 0;
  for (let i = 0; i < W; i++) mx = Math.max(mx, Math.abs(x[i]));
  const th = mx * ONSET_THRESHOLD;
  for (let i = 0; i < W; i++) if (Math.abs(x[i]) >= th) return i / SR;
  return 0;
}
function encodeMp3(x, kbps) {
  const enc = new Mp3Encoder(1, SR, kbps);
  const chunks = [];
  const block = 1152;
  for (let i = 0; i < x.length; i += block) {
    const n = Math.min(block, x.length - i);
    const p = new Int16Array(n);
    for (let j = 0; j < n; j++) {
      const s = Math.max(-1, Math.min(1, x[i + j]));
      p[j] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
    const out = enc.encodeBuffer(p);
    if (out.length) chunks.push(Buffer.from(out));
  }
  const end = enc.flush();
  if (end.length) chunks.push(Buffer.from(end));
  return Buffer.concat(chunks);
}

/* ------------------------------------------------------------------ */
/* compositions                                                        */
/* ------------------------------------------------------------------ */

const TRACKS = [
  /* 1 ─────────────────────────────────────────────────────────── */
  {
    id: 'front-porch-shuffle',
    title: 'Front Porch Shuffle',
    genre: 'Blues',
    mood: 'Laid-back',
    key: 'A',
    mode: 'major',
    bpm: 90,
    beatsPerBar: 4,
    feel: 'shuffle',
    seed: 11,
    swing: 2 / 3,
    progression: ['A7', 'D7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
    difficulty: 'Easy',
    skillLevel: 'Beginner',
    instrumentFocus: ['guitar', 'piano', 'vocals'],
    tags: ['12-bar blues', 'shuffle', 'dominant 7ths', 'quick change', 'turnaround'],
    description: 'A classic 12-bar shuffle with a quick change to the IV in bar 2 and a V7 turnaround. Organ comping, boogie bass line and brushed-up shuffle drums.',
    scales: ['A minor pentatonic', 'A blues scale', 'A major pentatonic', 'A mixolydian'],
    tips: {
      guitar: 'A minor pentatonic (5th fret box) works over all three chords. Bend the 3rd (C) toward C♯ over A7 and land on chord tones at each change.',
      piano: 'Shell voicings (3rd + ♭7) with the left hand: A7 = C♯–G, D7 = F♯–C, E7 = G♯–D. Right hand: blues-scale licks with grace notes.',
      bass: 'Play the boogie pattern R–3–5–6–♭7–6–5–3. Mute the bass stem to take over the low end.',
      drums: 'Shuffle feel: swing every 8th note as a triplet. Mute the drum stem and keep the hi-hat on the triplet grid.',
      vocals: 'Call-and-response: sing a 2-bar phrase, then leave 2 bars for the band. Target C♯ over A7 and A over D7.',
    },
    cover: { from: '#1e3a8a', to: '#0f172a', accent: '#60a5fa', motif: 'waves' },
    exportStems: true,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.9, fx: (x) => saturate(reverb(x, { wet: 0.12, room: 0.6 }), 1.3) },
      bass: { label: 'Bass', role: 'bass', level: 0.75, fx: (x) => lowpass(x, 1600) },
      keys: { label: 'Organ', role: 'keys', level: 0.5, fx: (x) => reverb(lowpass(x, 5000), { wet: 0.22 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(63, { maxNotes: 4 });
      prog.forEach((sym, bar) => {
        // drums
        for (let bt = 0; bt < 4; bt++) {
          hat(s.drums, T.at(bar, bt), bt % 2 ? 0.55 : 0.48);
          hat(s.drums, T.at(bar, bt + 0.5), 0.3);
        }
        kick(s.drums, T.at(bar, 0), 1);
        kick(s.drums, T.at(bar, 2), 0.82);
        if (bar % 4 === 3) kick(s.drums, T.at(bar, 3.5), 0.45);
        snare(s.drums, T.at(bar, 1), 0.72);
        if (bar === prog.length - 1) {
          [3, 3 + 1 / 3, 3 + 2 / 3].forEach((p, i) => snare(s.drums, T.at(bar, p, { straight: true }), 0.45 + i * 0.15));
        } else snare(s.drums, T.at(bar, 3), 0.72);
        if (bar === 0) crash(s.drums, T.at(0, 0), 0.55);
        // bass: boogie line, ascending on the first bar of a chord, descending on the second
        const r = rootMidi(sym, 31);
        const second = bar > 0 && prog[bar - 1] === sym;
        const line = bar === prog.length - 1 ? [0, 4, 7, 10] : second ? [10, 9, 7, 4] : [0, 4, 7, 9];
        line.forEach((iv, bt) => {
          bassNote(s.bass, T.at(bar, bt), T.beat * 0.6, r + iv, bt === 0 ? 1 : 0.82, { harm: 7, bright: 1.4, decay: 1.6, drive: 1.6 });
          bassNote(s.bass, T.at(bar, bt + 0.5), T.beat * 0.25, r + iv, 0.42, { harm: 7, bright: 1.6, decay: 2, drive: 1.6 });
        });
        // organ: soft held chord + shuffle stabs
        const ch = voice(sym);
        ch.forEach((m) => organ(s.keys, T.at(bar, 0), T.bar * 0.95, m, 0.32));
        for (const [p, len, v] of [
          [1, 0.4, 0.75],
          [2.5, 0.3, 0.6],
          [3, 0.45, 0.7],
        ])
          ch.forEach((m) => organ(s.keys, T.at(bar, p), T.beat * len, m, v));
      });
    },
  },

  /* 2 ─────────────────────────────────────────────────────────── */
  {
    id: 'rainy-window-lofi',
    title: 'Rainy Window',
    genre: 'Lo-fi',
    mood: 'Chill',
    key: 'C',
    mode: 'major',
    bpm: 80,
    beatsPerBar: 4,
    feel: 'swing',
    seed: 22,
    swing: 0.6,
    progression: ['Dm9', 'G13', 'Cmaj9', 'Am9', 'Dm9', 'G13', 'Em7', 'A7b9', 'Fmaj9', 'Fm9', 'Em7', 'A7b9', 'Dm9', 'G13', 'Cmaj9', 'A7b9'],
    difficulty: 'Medium',
    skillLevel: 'Intermediate',
    instrumentFocus: ['piano', 'guitar', 'bass'],
    tags: ['ii–V–I', 'extended chords', 'borrowed iv', 'lazy swing', 'vinyl texture'],
    description: 'Mellow ii–V–I changes in C with a borrowed F minor and secondary dominants. Laid-back boom-bap drums with a little vinyl crackle, warm bass and electric piano.',
    scales: ['C major (D dorian over Dm9)', 'C major pentatonic', 'A harmonic minor over A7♭9'],
    tips: {
      guitar: 'Use 3-note jazz voicings on the D/G/B strings. Over A7♭9 try a B♭ diminished arpeggio — it resolves smoothly into Dm9.',
      piano: 'Rootless voicings: Dm9 = F–A–C–E, G13 = F–B–E, Cmaj9 = E–G–B–D. Lay the timing slightly behind the beat.',
      bass: 'Mute the bass stem: root on beat 1, fifth on the "and" of 3, chromatic approach into the next root.',
      drums: 'Swing the hi-hat 8ths lightly and let the snare sit late (a few ms behind) for the lo-fi feel.',
      vocals: 'Hum or scat long notes from the C major pentatonic; the 9ths (E over Dm9, D over Cmaj9) sound especially dreamy.',
    },
    cover: { from: '#7c3aed', to: '#1e1b4b', accent: '#f0abfc', motif: 'rain' },
    exportStems: true,
    stems: {
      drums: { label: 'Drums + vinyl texture', role: 'drums', level: 0.85, fx: (x) => saturate(reverb(lowpass(x, 6500), { wet: 0.1 }), 1.6) },
      bass: { label: 'Bass', role: 'bass', level: 0.7, fx: (x) => lowpass(x, 900) },
      keys: { label: 'Electric piano', role: 'keys', level: 0.55, fx: (x) => reverb(lowpass(x, 3200), { wet: 0.3, room: 0.82 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(63, { rootless: true, maxNotes: 4 });
      crackle(s.drums, 6, 0.05);
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 8; i++) {
          if (R() < 0.08 && i % 2) continue;
          hat(s.drums, T.at(bar, i / 2), i % 2 ? 0.26 : 0.42, bar % 4 === 3 && i === 7);
        }
        kick(s.drums, T.at(bar, 0), 1, { f0: 110, decay: 6 });
        kick(s.drums, T.at(bar, 1.75), 0.45, { f0: 110, decay: 6 });
        kick(s.drums, T.at(bar, 2.5), 0.85, { f0: 110, decay: 6 });
        snare(s.drums, T.at(bar, 1) + 0.016, 0.7, { tone: 175, decay: 14 });
        snare(s.drums, T.at(bar, 3) + 0.016, 0.7, { tone: 175, decay: 14 });
        // bass
        const r = rootMidi(sym, 31);
        const next = prog[(bar + 1) % prog.length];
        const nr = nearestPc(chordInfo(next).root, r, 28, 48);
        const o = { harm: 4, bright: 2, decay: 0.9, tilt: 1.5, drive: 1.4 };
        bassNote(s.bass, T.at(bar, 0), T.beat * 1.6, r, 0.95, o);
        bassNote(s.bass, T.at(bar, 2.5), T.beat * 0.8, r + 7, 0.7, o);
        bassNote(s.bass, T.at(bar, 3.5), T.beat * 0.4, nr + (nr > r + 7 ? -1 : 1), 0.55, o);
        // electric piano: rolled chord on 1, softer re-hit on the "and" of 3
        const ch = voice(sym);
        ch.forEach((m, i) => epiano(s.keys, T.at(bar, 0) + i * 0.014, T.beat * 2, m, 0.7));
        ch.forEach((m, i) => epiano(s.keys, T.at(bar, 2.5) + i * 0.01, T.beat * 1.3, m, 0.45));
      });
    },
  },

  /* 3 ─────────────────────────────────────────────────────────── */
  {
    id: 'highway-lights-rock',
    title: 'Highway Lights',
    genre: 'Rock',
    mood: 'Energetic',
    key: 'E',
    mode: 'major',
    bpm: 120,
    beatsPerBar: 4,
    feel: 'straight',
    seed: 33,
    progression: ['E5', 'E5', 'D5', 'A5', 'E5', 'E5', 'D5', 'A5', 'A5', 'A5', 'E5', 'E5', 'B5', 'A5', 'E5', 'B5'],
    difficulty: 'Easy',
    skillLevel: 'Basic',
    instrumentFocus: ['guitar', 'drums', 'bass'],
    tags: ['power chords', 'I–♭VII–IV', 'driving 8ths', 'mixolydian'],
    description: 'Driving power-chord rock: palm-muted 8ths on the verse, open chords on the second half, with a V–IV–I–V turnaround back to the top.',
    scales: ['E minor pentatonic', 'E major pentatonic', 'E mixolydian'],
    tips: {
      guitar: 'Power chords have no 3rd, so both E minor pentatonic (bluesy) and E major pentatonic (bright) work. D5 is the ♭VII borrowed from E mixolydian.',
      piano: 'Double the power chords in octaves with the left hand; right hand plays E–B–E stabs or the E major pentatonic.',
      bass: 'Mute the bass stem and lock 8th-note roots to the kick drum. Walk B–C♯–D♯ into E at the turnaround.',
      drums: 'Mute the drum stem: kick on 1, 3 and the "and" of 3, snare on 2 and 4, straight 8ths on the hi-hat, fills every 8 bars.',
      vocals: 'Belt long notes on E and B; the melody can move freely over the E major pentatonic.',
    },
    cover: { from: '#dc2626', to: '#1c1917', accent: '#fbbf24', motif: 'stripes' },
    exportStems: true,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.95, fx: (x) => saturate(reverb(x, { wet: 0.12, room: 0.65 }), 1.4) },
      bass: { label: 'Bass', role: 'bass', level: 0.75, fx: (x) => lowpass(x, 2200) },
      guitar: { label: 'Rhythm guitar', role: 'guitar', level: 0.65, fx: (x) => reverb(highpass(x, 90), { wet: 0.14, room: 0.6 }) },
    },
    compose({ T, s, prog }) {
      prog.forEach((sym, bar) => {
        const fill = bar === 7 || bar === 15;
        for (let i = 0; i < 8; i++) if (!(fill && i >= 6)) hat(s.drums, T.at(bar, i / 2), i % 2 ? 0.32 : 0.5);
        kick(s.drums, T.at(bar, 0), 1);
        kick(s.drums, T.at(bar, 2), 0.9);
        kick(s.drums, T.at(bar, 2.5), 0.7);
        snare(s.drums, T.at(bar, 1), 0.85);
        if (!fill) snare(s.drums, T.at(bar, 3), 0.85);
        else {
          snare(s.drums, T.at(bar, 3), 0.75);
          tom(s.drums, T.at(bar, 3.25), 0.75, 190);
          tom(s.drums, T.at(bar, 3.5), 0.8, 140);
          tom(s.drums, T.at(bar, 3.75), 0.85, 100);
        }
        if (bar === 0 || bar === 8) crash(s.drums, T.at(bar, 0), 0.6);
        // bass: driving 8ths
        const br = rootMidi(sym, 26);
        for (let i = 0; i < 8; i++) bassNote(s.bass, T.at(bar, i / 2), T.beat * 0.42, br, i % 2 ? 0.75 : 0.95, { harm: 10, bright: 0.9, decay: 1.2, drive: 2 });
        // guitar
        const gr = rootMidi(sym, 38);
        const chord = [gr, gr + 7, gr + 12];
        if (bar < 8) {
          powerChord(s.guitar, T.at(bar, 0), T.beat * 0.9, chord, 0.9);
          for (let i = 2; i < 8; i++) powerChord(s.guitar, T.at(bar, i / 2), T.beat * 0.42, chord, 0.75, { mute: true });
        } else {
          powerChord(s.guitar, T.at(bar, 0), T.beat * 1.4, chord, 0.95);
          powerChord(s.guitar, T.at(bar, 1.5), T.beat * 0.9, chord, 0.8);
          powerChord(s.guitar, T.at(bar, 2.5), T.beat * 1.4, chord, 0.85);
        }
      });
    },
  },

  /* 4 ─────────────────────────────────────────────────────────── */
  {
    id: 'sunday-drive-pop',
    title: 'Sunday Drive',
    genre: 'Pop',
    mood: 'Uplifting',
    key: 'G',
    mode: 'major',
    bpm: 100,
    beatsPerBar: 4,
    feel: 'straight',
    seed: 44,
    progression: ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C'],
    difficulty: 'Easy',
    skillLevel: 'Beginner',
    instrumentFocus: ['guitar', 'piano', 'vocals', 'any'],
    tags: ['I–V–vi–IV', 'four chords', 'singer-songwriter', 'open chords'],
    description: 'The famous I–V–vi–IV progression in G: piano, warm pad, bass and a light pop beat. Perfect for first chord changes and strumming.',
    scales: ['G major', 'G major pentatonic', 'E minor pentatonic'],
    tips: {
      guitar: 'Open chords G – D – Em – C, one bar each. Try the strum D–D–U–U–D–U and keep your hand moving.',
      piano: 'Root-position triads with the right hand: G (G–B–D), D (F♯–A–D), Em (E–G–B), C (C–E–G); left hand plays the roots.',
      bass: 'Roots on every 8th note; add an octave jump on beat 3 for movement.',
      drums: 'Kick on 1 and 3 (plus the "and" of 2), snare on 2 and 4, steady 8th-note hi-hat.',
      vocals: 'Any note of G major pentatonic fits every chord; start phrases on B or D.',
    },
    cover: { from: '#f59e0b', to: '#be123c', accent: '#fde68a', motif: 'sun' },
    exportStems: false,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.85, fx: (x) => saturate(reverb(x, { wet: 0.12 }), 1.3) },
      bass: { label: 'Bass', role: 'bass', level: 0.7, fx: (x) => lowpass(x, 1500) },
      keys: { label: 'Piano', role: 'keys', level: 0.6, fx: (x) => reverb(x, { wet: 0.22 }) },
      pad: { label: 'Pad', role: 'pad', level: 0.3, fx: (x) => reverb(lowpass(x, 2400), { wet: 0.4 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(65, { maxNotes: 3 });
      const padVoice = makeVoicer(58, { maxNotes: 3 });
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 8; i++) hat(s.drums, T.at(bar, i / 2), i % 2 ? 0.3 : 0.45, bar >= 8 && i === 5);
        kick(s.drums, T.at(bar, 0), 1);
        kick(s.drums, T.at(bar, 1.5), 0.6);
        kick(s.drums, T.at(bar, 2), 0.9);
        snare(s.drums, T.at(bar, 1), 0.8, { tone: 200, decay: 15 });
        snare(s.drums, T.at(bar, 3), 0.8, { tone: 200, decay: 15 });
        if (bar === 0 || bar === 8) crash(s.drums, T.at(bar, 0), 0.5);
        if (bar === 15) [3, 3.25, 3.5, 3.75].forEach((p, i) => snare(s.drums, T.at(bar, p), 0.4 + i * 0.12));
        const r = rootMidi(sym, 31);
        const o = { harm: 7, bright: 1.1, decay: 1.2, drive: 1.5 };
        [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((p, i) => bassNote(s.bass, T.at(bar, p), T.beat * 0.42, i === 5 ? r + 12 : r, i % 2 ? 0.7 : 0.9, o));
        const ch = voice(sym);
        for (const [p, len, v] of [
          [0, 1.4, 0.8],
          [1.5, 0.9, 0.6],
          [2.5, 0.5, 0.55],
          [3, 1, 0.65],
        ])
          ch.forEach((m) => piano(s.keys, T.at(bar, p), T.beat * len, m, v));
        piano(s.keys, T.at(bar, 0), T.beat * 3.8, r + 12, 0.55);
        padVoice(sym).forEach((m) => pad(s.pad, T.at(bar, 0, { exact: true }), T.bar, m, 0.55));
      });
    },
  },

  /* 5 ─────────────────────────────────────────────────────────── */
  {
    id: 'blue-room-jazz',
    title: 'Blue Room ii–V–I',
    genre: 'Jazz',
    mood: 'Sophisticated',
    key: 'Bb',
    mode: 'major',
    bpm: 130,
    beatsPerBar: 4,
    feel: 'swing',
    seed: 55,
    swing: 0.64,
    progression: ['Cm7', 'F7', 'Bbmaj7', 'Gm7', 'Cm7', 'F7', 'Bbmaj7', 'Bbmaj7', 'Ebmaj7', 'Ab7', 'Dm7', 'G7', 'Cm7', 'F7', 'Bbmaj7', 'G7'],
    difficulty: 'Hard',
    skillLevel: 'Advanced',
    instrumentFocus: ['piano', 'guitar', 'bass'],
    tags: ['ii–V–I', 'walking bass', 'swing', 'rootless voicings', 'turnaround'],
    description: 'Medium-up swing in B♭: chains of ii–V–I with a backdoor A♭7 and a VI7 turnaround. Walking bass, ride-cymbal swing and Charleston piano comping.',
    scales: ['B♭ major', 'C dorian over Cm7', 'F mixolydian / F altered over F7', 'B♭ bebop major'],
    tips: {
      guitar: 'Drop-2 or shell voicings (root–3rd–7th). Outline each ii–V with 8th-note arpeggios and resolve the 7th of F7 (E♭) down to D on B♭maj7.',
      piano: 'Rootless A/B voicings in the left hand (Cm7 = E♭–G–B♭–D, F7 = E♭–G–A–D). Right hand: bebop lines on the beat.',
      bass: 'This track is mix-only (no isolated bass), so lower the volume or play an octave higher: chord tones on 1 and 3, chromatic approach on beat 4.',
      drums: 'Ride pattern "ding, ding-a, ding, ding-a", hi-hat on 2 and 4, feather the kick very softly.',
      vocals: 'Scat on chord tones: target the 3rds (E♭ on Cm7, A on F7, D on B♭maj7) on strong beats.',
    },
    cover: { from: '#0e7490', to: '#082f49', accent: '#67e8f9', motif: 'circles' },
    exportStems: false,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.6, fx: (x) => reverb(x, { wet: 0.16, room: 0.7 }) },
      bass: { label: 'Upright bass', role: 'bass', level: 0.8, fx: (x) => lowpass(x, 1100) },
      keys: { label: 'Piano', role: 'keys', level: 0.55, fx: (x) => reverb(x, { wet: 0.22 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(62, { rootless: true, maxNotes: 4 });
      let prevB = rootMidi(prog[0], 31);
      const up = { harm: 5, bright: 2.2, decay: 2.4, tilt: 1.3, attack: 0.008, drive: 1.3, thump: 0.3 };
      prog.forEach((sym, bar) => {
        // ride "spang-a-lang", hi-hat foot on 2 & 4, feathered kick
        for (const [p, v] of [
          [0, 0.55],
          [1, 0.7],
          [1.5, 0.4],
          [2, 0.55],
          [3, 0.7],
          [3.5, 0.4],
        ])
          ride(s.drums, T.at(bar, p), v);
        hat(s.drums, T.at(bar, 1), 0.3);
        hat(s.drums, T.at(bar, 3), 0.3);
        for (let bt = 0; bt < 4; bt++) kick(s.drums, T.at(bar, bt), bar === 0 && bt === 0 ? 0.9 : 0.16, { f0: 90, decay: 9 });
        for (let i = 0; i < 8; i++) if (R() < 0.14) snare(s.drums, T.at(bar, i / 2), rr(0.15, 0.3), { decay: 22 });
        if (bar === 0) crash(s.drums, T.at(0, 0), 0.4);
        if (bar === 15) [2.5, 3, 3.5].forEach((p, i) => snare(s.drums, T.at(bar, p), 0.4 + i * 0.12));
        // walking bass
        const { root, iv } = chordInfo(sym);
        const b0 = nearestPc(root, prevB, 28, 46);
        const b1 = nearestPc((root + iv[1]) % 12, b0 + 3, 28, 50);
        const b2 = nearestPc((root + iv[2]) % 12, b1 + 2, 28, 50);
        const nextRoot = chordInfo(prog[(bar + 1) % prog.length]).root;
        const nr = nearestPc(nextRoot, b2, 28, 46);
        const b3 = nr + (b2 > nr ? 1 : -1);
        [b0, b1, b2, b3].forEach((m, bt) => bassNote(s.bass, T.at(bar, bt), T.beat * 0.88, m, [0.95, 0.75, 0.85, 0.72][bt], up));
        prevB = b3;
        // Charleston-ish comping, varied per bar
        const ch = voice(sym);
        const pattern = bar % 4 === 3 ? [[0, 0.5, 0.55], [2.5, 1, 0.5]] : R() < 0.5 ? [[0, 0.5, 0.55], [1.5, 0.9, 0.5]] : [[0.5, 0.4, 0.45], [2, 0.8, 0.5]];
        for (const [p, len, v] of pattern) ch.forEach((m, i) => piano(s.keys, T.at(bar, p) + i * 0.004, T.beat * len, m, v));
      });
    },
  },

  /* 6 ─────────────────────────────────────────────────────────── */
  {
    id: 'pocket-change-funk',
    title: 'Pocket Change',
    genre: 'Funk',
    mood: 'Groovy',
    key: 'E',
    mode: 'minor',
    bpm: 100,
    beatsPerBar: 4,
    feel: '16th swing',
    seed: 66,
    swing16: 0.54,
    progression: ['Em9', 'Em9', 'A9', 'A9', 'Em9', 'Em9', 'A9', 'A9', 'Cmaj7', 'Cmaj7', 'B7#9', 'B7#9', 'Em9', 'Em9', 'A9', 'B7#9'],
    difficulty: 'Medium',
    skillLevel: 'Intermediate',
    instrumentFocus: ['bass', 'guitar', 'drums'],
    tags: ['16th-note groove', 'dorian vamp', 'chicken scratch', 'syncopation'],
    description: 'A tight E dorian vamp (Em9 ↔ A9) with a Cmaj7 – B7♯9 bridge. 16th-note hi-hats, ghost notes, popping bass and muted-scratch guitar.',
    scales: ['E dorian', 'E minor pentatonic', 'E blues scale', 'B altered / E harmonic minor over B7♯9'],
    tips: {
      guitar: 'Keep your strumming hand moving in 16ths; fret Em9 / A9 high on the neck and only let the accented strokes ring.',
      piano: 'Clavinet-style stabs on the off-beat 16ths; E dorian (C♯ is the colour note) over the vamp.',
      bass: 'Syncopated 16ths: root on 1, octave pops on the "e" and "a". Lock with the kick and leave space.',
      drums: '16th-note hi-hat with accents on the beat, snare on 2 and 4, soft ghost notes in between.',
      vocals: 'Short rhythmic phrases; the minor pentatonic (E–G–A–B–D) is always safe.',
    },
    cover: { from: '#16a34a', to: '#14532d', accent: '#bef264', motif: 'zigzag' },
    exportStems: false,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.9, fx: (x) => saturate(reverb(x, { wet: 0.08, room: 0.5 }), 1.5) },
      bass: { label: 'Bass', role: 'bass', level: 0.8, fx: (x) => lowpass(x, 2600) },
      guitar: { label: 'Guitar', role: 'guitar', level: 0.45, fx: (x) => reverb(highpass(x, 250), { wet: 0.1 }) },
      keys: { label: 'Electric piano', role: 'keys', level: 0.3, fx: (x) => reverb(x, { wet: 0.25 }) },
    },
    compose({ T, s, prog }) {
      const gVoice = makeVoicer(68, { rootless: true, maxNotes: 3 });
      const kVoice = makeVoicer(60, { rootless: true, maxNotes: 4 });
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 16; i++) hat(s.drums, T.at(bar, i / 4), [0.48, 0.22, 0.34, 0.22][i % 4], i === 14 && bar % 2 === 1);
        const kicks = bar % 2 ? [0, 1.75, 2.5] : [0, 0.75, 2.5, 2.75];
        kicks.forEach((p, i) => kick(s.drums, T.at(bar, p), i === 0 ? 1 : 0.8, { f0: 130, decay: 9 }));
        snare(s.drums, T.at(bar, 1), 0.9, { tone: 210, decay: 20 });
        snare(s.drums, T.at(bar, 3), 0.9, { tone: 210, decay: 20 });
        [1.75, 2.25, 3.75].forEach((p) => snare(s.drums, T.at(bar, p), 0.16, { tone: 210, decay: 30 }));
        // bass
        const r = rootMidi(sym, 28);
        const o = { harm: 9, bright: 0.8, decay: 2.4, drive: 2.2 };
        for (const [p, iv, len, v] of [
          [0, 0, 0.45, 1],
          [0.75, 0, 0.2, 0.7],
          [1.5, 12, 0.18, 0.85],
          [1.75, 10, 0.2, 0.6],
          [2.5, 0, 0.4, 0.85],
          [3, 7, 0.2, 0.7],
          [3.5, 10, 0.2, 0.7],
          [3.75, 12, 0.18, 0.8],
        ])
          bassNote(s.bass, T.at(bar, p), T.beat * len, r + iv, v, o);
        // chicken-scratch guitar: accented 16ths ring briefly, the rest are muted scratches
        const g = gVoice(sym);
        for (let i = 0; i < 16; i++) {
          const accent = [2, 6, 7, 10, 14].includes(i);
          strum(s.guitar, T.at(bar, i / 4), g, accent ? 0.8 : 0.22, { down: i % 2 === 0, spread: 0.004, dur: accent ? 0.13 : 0.025, damp: 0.993, bright: 0.75, rel: 0.02 });
        }
        if (bar % 2 === 0) kVoice(sym).forEach((m) => epiano(s.keys, T.at(bar, 0), T.beat * 1.8, m, 0.5));
      });
    },
  },

  /* 7 ─────────────────────────────────────────────────────────── */
  {
    id: 'low-tide-bossa',
    title: 'Low Tide',
    genre: 'Latin',
    mood: 'Warm',
    key: 'D',
    mode: 'minor',
    bpm: 130,
    beatsPerBar: 4,
    feel: 'straight',
    seed: 77,
    progression: ['Dm9', 'Dm9', 'Gm9', 'Gm9', 'Em7b5', 'A7b9', 'Dm9', 'Dm9', 'Bbmaj7', 'Bbmaj7', 'Gm9', 'C9', 'Fmaj7', 'Em7b5', 'A7b9', 'A7b9'],
    difficulty: 'Medium',
    skillLevel: 'Intermediate',
    instrumentFocus: ['guitar', 'piano', 'vocals'],
    tags: ['bossa nova', 'minor ii–V–i', 'nylon guitar', 'syncopation'],
    description: 'A gentle bossa nova in D minor: nylon-string comping on a two-bar syncopated pattern, upright bass with anticipations, cross-stick and shaker.',
    scales: ['D dorian', 'D natural minor', 'D harmonic minor over A7♭9'],
    tips: {
      guitar: 'Thumb plays nothing here (the bass covers it) — comp the syncopated chord pattern with your fingers: bar 1 "1 . 2 . . & . &", bar 2 ". & . 3 . ."',
      piano: 'Left hand: 3rd + 7th shells; right hand: soft melodies from D dorian, resolving C♯ (from A7♭9) up to D.',
      bass: 'Root on 1, fifth on 3, anticipate the next chord on the "and" of 4.',
      drums: 'Cross-stick follows the bossa clave (3-2), shaker in straight 8ths, kick like a surdo on 1 and 3.',
      vocals: 'Soft, breathy phrases; the 9th (E over Dm9) is a classic bossa colour.',
    },
    cover: { from: '#0891b2', to: '#134e4a', accent: '#fde68a', motif: 'waves' },
    exportStems: false,
    stems: {
      drums: { label: 'Percussion', role: 'drums', level: 0.55, fx: (x) => reverb(x, { wet: 0.15 }) },
      bass: { label: 'Upright bass', role: 'bass', level: 0.75, fx: (x) => lowpass(x, 900) },
      guitar: { label: 'Nylon guitar', role: 'guitar', level: 0.7, fx: (x) => reverb(lowpass(x, 4500), { wet: 0.22 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(61, { rootless: true, maxNotes: 4 });
      const up = { harm: 5, bright: 2.2, decay: 1.8, tilt: 1.3, attack: 0.01, drive: 1.2, thump: 0.3 };
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 8; i++) shaker(s.drums, T.at(bar, i / 2), i % 2 ? 0.25 : 0.4);
        const clave = bar % 2 === 0 ? [0, 1.5, 3] : [1, 2.5];
        clave.forEach((p) => rim(s.drums, T.at(bar, p), 0.5));
        kick(s.drums, T.at(bar, 0), bar === 0 ? 0.9 : 0.7, { f0: 95, f1: 42, decay: 6 });
        kick(s.drums, T.at(bar, 1.5), 0.3, { f0: 95, f1: 42, decay: 6 });
        kick(s.drums, T.at(bar, 2), 0.6, { f0: 95, f1: 42, decay: 6 });
        kick(s.drums, T.at(bar, 3.5), 0.3, { f0: 95, f1: 42, decay: 6 });
        // bass: root on 1, fifth on 3, anticipate next chord's root on the "and" of 4
        const { root, iv } = chordInfo(sym);
        const r = rootMidi(sym, 33);
        const fifth = nearestPc((root + iv[2]) % 12, r - 5, 28, 48);
        const nr = nearestPc(chordInfo(prog[(bar + 1) % prog.length]).root, r, 30, 46);
        bassNote(s.bass, T.at(bar, 0), T.beat * 1.4, r, 0.95, up);
        bassNote(s.bass, T.at(bar, 1.5), T.beat * 0.45, fifth, 0.55, up);
        bassNote(s.bass, T.at(bar, 2), T.beat * 1.4, fifth, 0.85, up);
        bassNote(s.bass, T.at(bar, 3.5), T.beat * 0.45, nr, 0.65, up);
        // nylon guitar comping (2-bar pattern)
        const ch = voice(sym);
        const comp = bar % 2 === 0 ? [0, 1, 2.5, 3.5] : [0.5, 2, 3];
        comp.forEach((p) => strum(s.guitar, T.at(bar, p), ch, rr(0.5, 0.62), { spread: 0.007, dur: T.beat * 0.55, damp: 0.995, bright: 0.32, level: 0.4 }));
      });
    },
  },

  /* 8 ─────────────────────────────────────────────────────────── */
  {
    id: 'meadow-waltz-acoustic',
    title: 'Meadow Waltz',
    genre: 'Folk',
    mood: 'Peaceful',
    key: 'D',
    mode: 'major',
    bpm: 96,
    beatsPerBar: 3,
    feel: 'straight',
    seed: 88,
    progression: ['D', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'A', 'D', 'D7', 'G', 'Gm', 'D', 'A', 'D', 'A'],
    difficulty: 'Easy',
    skillLevel: 'Beginner',
    instrumentFocus: ['guitar', 'piano', 'vocals'],
    tags: ['3/4 waltz', 'acoustic', 'open chords', 'minor iv', 'bass-strum-strum'],
    description: 'A gentle acoustic waltz in 3/4: "bass–strum–strum" steel-string guitar, soft strings, upright bass and brushed percussion. Features a lovely G → Gm minor-iv moment.',
    scales: ['D major', 'D major pentatonic', 'B minor pentatonic'],
    tips: {
      guitar: 'Pick the root on beat 1, strum beats 2 and 3. Chords: D, G, A, Bm (barre or Bm7), Em, D7 and Gm (barre at the 3rd fret).',
      piano: 'Left hand: root on 1, triad on 2 and 3 ("oom-pah-pah"). Right hand: melody from D major pentatonic.',
      bass: 'Root on beat 1 of every bar; add the 5th on beat 3 for movement.',
      drums: 'Light brushes: swish on 2 and 3, soft kick on 1, shaker on every beat.',
      vocals: 'Count "1-2-3": phrases often start on beat 1 and hold over beats 2–3. Over Gm, sing B♭ for the bittersweet moment.',
    },
    cover: { from: '#65a30d', to: '#365314', accent: '#fef08a', motif: 'hills' },
    exportStems: false,
    stems: {
      drums: { label: 'Percussion', role: 'drums', level: 0.4, fx: (x) => reverb(x, { wet: 0.2 }) },
      bass: { label: 'Upright bass', role: 'bass', level: 0.6, fx: (x) => lowpass(x, 800) },
      guitar: { label: 'Acoustic guitar', role: 'guitar', level: 0.8, fx: (x) => reverb(highpass(x, 80), { wet: 0.22 }) },
      pad: { label: 'Strings', role: 'pad', level: 0.3, fx: (x) => reverb(lowpass(x, 2200), { wet: 0.5 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(62, { maxNotes: 4 });
      const padVoice = makeVoicer(64, { maxNotes: 3 });
      const up = { harm: 5, bright: 2.2, decay: 1.6, tilt: 1.3, attack: 0.012, drive: 1.2, thump: 0.25 };
      prog.forEach((sym, bar) => {
        kick(s.drums, T.at(bar, 0), 0.75, { f0: 90, f1: 45, decay: 7 });
        for (let bt = 0; bt < 3; bt++) {
          shaker(s.drums, T.at(bar, bt), 0.35);
          shaker(s.drums, T.at(bar, bt + 0.5), 0.18);
        }
        brush(s.drums, T.at(bar, 1), 0.5);
        brush(s.drums, T.at(bar, 2), 0.4);
        const { root, iv } = chordInfo(sym);
        const gr = rootMidi(sym, 40);
        const alt = bar % 2 ? nearestPc((root + iv[2]) % 12, gr - 3, 40, 52) : gr;
        pluck(s.guitar, T.at(bar, 0), alt, 0.9, { dur: T.beat * 1.5, damp: 0.997, bright: 0.6 });
        const ch = voice(sym);
        strum(s.guitar, T.at(bar, 1), ch, 0.55, { spread: 0.011, dur: T.beat * 0.9, damp: 0.996, bright: 0.7 });
        strum(s.guitar, T.at(bar, 2), ch, 0.45, { down: false, spread: 0.009, dur: T.beat * 0.9, damp: 0.996, bright: 0.7 });
        const br = rootMidi(sym, 33);
        bassNote(s.bass, T.at(bar, 0), T.beat * 1.8, br, 0.85, up);
        bassNote(s.bass, T.at(bar, 2), T.beat * 0.8, nearestPc((root + iv[2]) % 12, br + 4, 30, 50), 0.55, up);
        padVoice(sym).forEach((m) => pad(s.pad, T.at(bar, 0, { exact: true }), T.bar, m, 0.5));
      });
    },
  },

  /* 9 ─────────────────────────────────────────────────────────── */
  {
    id: 'midnight-minor-blues',
    title: 'Midnight Minor',
    genre: 'Blues',
    mood: 'Moody',
    key: 'A',
    mode: 'minor',
    bpm: 66,
    beatsPerBar: 4,
    feel: 'shuffle',
    seed: 99,
    swing: 2 / 3,
    progression: ['Am7', 'Am7', 'Am7', 'Am7', 'Dm7', 'Dm7', 'Am7', 'Am7', 'F7', 'E7', 'Am7', 'E7'],
    difficulty: 'Medium',
    skillLevel: 'Intermediate',
    instrumentFocus: ['guitar', 'piano', 'vocals'],
    tags: ['minor blues', '12-bar', 'slow blues', '12/8 feel', '♭VI7–V7'],
    description: 'A slow 12-bar minor blues in A minor with a triplet (12/8) feel: brushed drums, round bass and late-night piano. Bars 9–10 use the classic F7 → E7 move.',
    scales: ['A minor pentatonic', 'A blues scale', 'A natural minor', 'A harmonic minor over E7'],
    tips: {
      guitar: 'A minor pentatonic box at the 5th fret all the way through; over E7 aim for G♯ (fret 4 on the low E or fret 6 on the D string area) and resolve it to A.',
      piano: 'Left hand: Am7 = A–G–C, Dm7 = D–C–F. Over F7 → E7 play the shells A–E♭ then G♯–D (the tritones slide down a half step).',
      bass: 'Long roots on beat 1 and 3, a walk-up of three triplet notes into each chord change. Mute the bass stem to play it yourself.',
      drums: 'Feel every beat as three: ride/hat on all triplets, snare on 2 and 4 with a soft ghost before it.',
      vocals: 'Slow phrases with space; sit on C (the minor 3rd) over Am7 and on G♯ over E7 for the tension before the turnaround.',
    },
    cover: { from: '#312e81', to: '#0f172a', accent: '#a78bfa', motif: 'rain' },
    exportStems: true,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.6, fx: (x) => reverb(x, { wet: 0.18, room: 0.7 }) },
      bass: { label: 'Bass', role: 'bass', level: 0.75, fx: (x) => lowpass(x, 1200) },
      keys: { label: 'Piano', role: 'keys', level: 0.6, fx: (x) => reverb(lowpass(x, 6000), { wet: 0.25 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(60, { maxNotes: 4 });
      const tri = [0, 1 / 3, 2 / 3];
      const up = { harm: 6, bright: 1.2, decay: 1.4, drive: 1.3 };
      prog.forEach((sym, bar) => {
        for (let bt = 0; bt < 4; bt++) tri.forEach((t, i) => (i === 1 ? null : ride(s.drums, T.at(bar, bt + t, { straight: true }), i === 0 ? 0.42 : 0.28)));
        kick(s.drums, T.at(bar, 0), 0.85, { f0: 110, f1: 45, decay: 6.5 });
        kick(s.drums, T.at(bar, 2), 0.55, { f0: 110, f1: 45, decay: 6.5 });
        [1, 3].forEach((bt) => {
          snare(s.drums, T.at(bar, bt - 1 / 3, { straight: true }), 0.18, { snappy: 0.5 });
          snare(s.drums, T.at(bar, bt), 0.58, { snappy: 0.8 });
        });
        if (bar === 0) crash(s.drums, T.at(0, 0), 0.4);
        // bass: roots on 1 and 3, triplet walk-up into the next chord
        const r = rootMidi(sym, 33);
        const next = prog[(bar + 1) % prog.length];
        const nr = nearestPc(chordInfo(next).root, r, 30, 48);
        bassNote(s.bass, T.at(bar, 0), T.beat * 1.6, r, 0.95, up);
        bassNote(s.bass, T.at(bar, 2), T.beat * 0.9, r + 7 <= 48 ? r + 7 : r - 5, 0.7, up);
        if (next !== sym) [-3, -2, -1].forEach((d, i) => bassNote(s.bass, T.at(bar, 3 + tri[i], { straight: true }), T.beat * 0.3, nr + d, 0.6, up));
        else bassNote(s.bass, T.at(bar, 3), T.beat * 0.9, r + 3, 0.55, up);
        // piano: soft chord on 1, triplet comp on 2-and-3 / 4-and-3
        const ch = voice(sym);
        ch.forEach((m) => piano(s.keys, T.at(bar, 0), T.beat * 1.8, m, 0.5));
        [1 + 2 / 3, 3 + 2 / 3].forEach((p) => ch.forEach((m) => piano(s.keys, T.at(bar, p, { straight: true }), T.beat * 0.5, m, 0.38)));
      });
    },
  },

  /* 10 ────────────────────────────────────────────────────────── */
  {
    id: 'dusty-road-country',
    title: 'Dusty Road',
    genre: 'Country',
    mood: 'Driving',
    key: 'G',
    mode: 'major',
    bpm: 112,
    beatsPerBar: 4,
    feel: 'straight',
    seed: 101,
    progression: ['G', 'G', 'C', 'C', 'G', 'G', 'D', 'D', 'G', 'G', 'C', 'C', 'D', 'D', 'G', 'G'],
    difficulty: 'Easy',
    skillLevel: 'Beginner',
    instrumentFocus: ['guitar', 'bass', 'vocals'],
    tags: ['country', 'train beat', 'I–IV–V', 'boom-chick', 'open chords'],
    description: 'A driving country train beat in G: brushed snare sixteenths, “boom-chick” bass and guitar alternating bass notes with strums. Only three open chords — G, C and D.',
    scales: ['G major pentatonic', 'G major', 'G mixolydian over D'],
    tips: {
      guitar: 'Boom-chick: pick the root on beats 1 and 3 (alternate with the 5th) and strum the treble strings on 2 and 4. Hybrid-pick if you can.',
      piano: 'Left hand plays root then 5th on 1 and 3; right hand short triads on 2 and 4.',
      bass: 'Root on 1, fifth on 3, walk up the scale in the last beat before each chord change.',
      drums: 'Train beat: constant brushed sixteenths on the snare with accents on 2 and 4; kick on 1 and 3.',
      vocals: 'Stay in G major pentatonic (G A B D E); land on the 3rd (B) over G for a classic country sound.',
    },
    cover: { from: '#b45309', to: '#451a03', accent: '#fde68a', motif: 'sun' },
    exportStems: false,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.55, fx: (x) => reverb(x, { wet: 0.12 }) },
      bass: { label: 'Bass', role: 'bass', level: 0.75, fx: (x) => lowpass(x, 1400) },
      guitar: { label: 'Acoustic guitar', role: 'guitar', level: 0.8, fx: (x) => reverb(highpass(x, 90), { wet: 0.18 }) },
    },
    compose({ T, s, prog }) {
      const voice = makeVoicer(64, { maxNotes: 4 });
      const up = { harm: 6, bright: 1.6, decay: 1.8, drive: 1.3 };
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 16; i++) brush(s.drums, T.at(bar, i / 4), i % 8 === 4 ? 0.75 : i % 4 === 0 ? 0.42 : 0.24);
        kick(s.drums, T.at(bar, 0), 0.85);
        kick(s.drums, T.at(bar, 2), 0.7);
        snare(s.drums, T.at(bar, 1), 0.35, { snappy: 0.6 });
        snare(s.drums, T.at(bar, 3), 0.35, { snappy: 0.6 });
        if (bar === 0) crash(s.drums, T.at(0, 0), 0.45);
        const { root, iv } = chordInfo(sym);
        const r = rootMidi(sym, 31);
        const fifth = nearestPc((root + iv[2]) % 12, r + 5, 30, 50);
        const next = prog[(bar + 1) % prog.length];
        bassNote(s.bass, T.at(bar, 0), T.beat * 0.9, r, 0.95, up);
        bassNote(s.bass, T.at(bar, 2), T.beat * 0.9, fifth, 0.8, up);
        if (next !== sym) {
          const nr = nearestPc(chordInfo(next).root, r, 30, 50);
          bassNote(s.bass, T.at(bar, 3), T.beat * 0.45, nr - 2, 0.6, up);
          bassNote(s.bass, T.at(bar, 3.5), T.beat * 0.45, nr - 1, 0.6, up);
        }
        // guitar boom-chick: bass note on 1 and 3 (root, then 5th), treble strums on 2 and 4 (+ "and" of 4)
        const gr = rootMidi(sym, 40);
        const g5 = nearestPc((root + iv[2]) % 12, gr + 3, 40, 55);
        pluck(s.guitar, T.at(bar, 0), gr, 0.85, { dur: T.beat * 0.9, damp: 0.995, bright: 0.65 });
        pluck(s.guitar, T.at(bar, 2), g5, 0.75, { dur: T.beat * 0.9, damp: 0.995, bright: 0.65 });
        const ch = voice(sym);
        strum(s.guitar, T.at(bar, 1), ch, 0.6, { spread: 0.009, dur: T.beat * 0.6, damp: 0.994, bright: 0.75 });
        strum(s.guitar, T.at(bar, 3), ch, 0.6, { spread: 0.009, dur: T.beat * 0.45, damp: 0.994, bright: 0.75 });
        strum(s.guitar, T.at(bar, 3.5), ch, 0.4, { down: false, spread: 0.007, dur: T.beat * 0.4, damp: 0.994, bright: 0.75 });
      });
    },
  },

  /* 11 ────────────────────────────────────────────────────────── */
  {
    id: 'island-time-reggae',
    title: 'Island Time',
    genre: 'Reggae',
    mood: 'Relaxed',
    key: 'G',
    mode: 'major',
    bpm: 76,
    beatsPerBar: 4,
    feel: 'straight',
    seed: 111,
    progression: ['G', 'C', 'D', 'C', 'G', 'C', 'D', 'C', 'Em', 'C', 'D', 'D'],
    difficulty: 'Easy',
    skillLevel: 'Beginner',
    instrumentFocus: ['guitar', 'piano', 'bass'],
    tags: ['reggae', 'one-drop', 'skank', 'offbeat', 'organ bubble'],
    description: 'A laid-back reggae one-drop in G: kick and cross-stick together on beat 3, guitar skank on 2 and 4, organ “bubble” and a melodic bass line with plenty of space.',
    scales: ['G major pentatonic', 'G major', 'E minor pentatonic'],
    tips: {
      guitar: 'Skank: short, muted down-strums on beats 2 and 4 on the higher strings — choke the chord right after hitting it.',
      piano: 'Bubble: left hand on the beat, right hand chord on the “and”, very short and even.',
      bass: 'Leave beat 1 mostly empty in a one-drop; play melodic phrases that land on beat 3 with the kick.',
      drums: 'One-drop: no kick on 1 — kick and cross-stick together on 3; hi-hat steady eighths.',
      vocals: 'Relaxed phrasing slightly behind the beat; G major pentatonic sits over every chord here.',
    },
    cover: { from: '#15803d', to: '#052e16', accent: '#facc15', motif: 'stripes' },
    exportStems: false,
    stems: {
      drums: { label: 'Drums', role: 'drums', level: 0.6, fx: (x) => reverb(x, { wet: 0.15 }) },
      bass: { label: 'Bass', role: 'bass', level: 0.9, fx: (x) => lowpass(x, 700) },
      guitar: { label: 'Skank guitar', role: 'guitar', level: 0.45, fx: (x) => reverb(highpass(x, 250), { wet: 0.2 }) },
      keys: { label: 'Organ', role: 'keys', level: 0.35, fx: (x) => reverb(lowpass(x, 3500), { wet: 0.2 }) },
    },
    compose({ T, s, prog }) {
      const skank = makeVoicer(66, { maxNotes: 3 });
      const bubble = makeVoicer(60, { maxNotes: 3 });
      const up = { harm: 4, bright: 0.9, decay: 1.2, drive: 1.1, thump: 0.4 };
      prog.forEach((sym, bar) => {
        for (let i = 0; i < 8; i++) hat(s.drums, T.at(bar, i / 2), i % 2 ? 0.3 : 0.42);
        kick(s.drums, T.at(bar, 2), 0.95, { f0: 100, f1: 44, decay: 7 });
        rim(s.drums, T.at(bar, 2), 0.7);
        if (bar % 4 === 3) [3, 3.25, 3.5].forEach((p, i) => tom(s.drums, T.at(bar, p), 0.45 + i * 0.1, 140 - i * 25));
        // bass: space on 1, phrase landing on 3
        const { root, iv } = chordInfo(sym);
        const r = rootMidi(sym, 31);
        const third = nearestPc((root + iv[1]) % 12, r + 4, 30, 50);
        const fifth = nearestPc((root + iv[2]) % 12, r + 7, 30, 50);
        bassNote(s.bass, T.at(bar, 0.5), T.beat * 0.45, r, 0.75, up);
        bassNote(s.bass, T.at(bar, 1), T.beat * 0.9, third, 0.7, up);
        bassNote(s.bass, T.at(bar, 2), T.beat * 1.2, r, 0.95, up);
        bassNote(s.bass, T.at(bar, 3.5), T.beat * 0.45, fifth, 0.6, up);
        // skank on 2 and 4 (short, choked strums)
        const ch = skank(sym);
        [1, 3].forEach((p) => strum(s.guitar, T.at(bar, p), ch, 0.7, { spread: 0.005, dur: T.beat * 0.16, damp: 0.99, bright: 0.85, rel: 0.02 }));
        // organ bubble: low note on the beat, chord on the "and"
        const bch = bubble(sym);
        for (let bt = 0; bt < 4; bt++) {
          organ(s.keys, T.at(bar, bt), T.beat * 0.3, bch[0] - 12, 0.35);
          bch.forEach((m) => organ(s.keys, T.at(bar, bt + 0.5), T.beat * 0.3, m, 0.3));
        }
      });
    },
  },
];

/* ------------------------------------------------------------------ */
/* build                                                               */
/* ------------------------------------------------------------------ */

function chordTimeline(prog, beatsPerBar) {
  const out = [];
  prog.forEach((sym, bar) => {
    const last = out[out.length - 1];
    if (last && last.symbol === sym) last.durationBeats += beatsPerBar;
    else out.push({ symbol: sym, startBar: bar, startBeat: 0, durationBeats: beatsPerBar });
  });
  return out;
}

function prettyKb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function buildTrack(def) {
  R = mulberry32(def.seed);
  const bars = def.progression.length;
  const T = makeTimeline({ bpm: def.bpm, beatsPerBar: def.beatsPerBar, swing: def.swing ?? 0.5, swing16: def.swing16 ?? 0.5 });
  const durationSec = bars * T.bar;
  const N = Math.round(durationSec * SR);
  const len = N + TAIL_SEC * SR;
  const s = {};
  for (const id of Object.keys(def.stems)) s[id] = new Float32Array(len);
  def.compose({ T, s, prog: def.progression });

  // per-stem processing, loop wrap, RMS balance
  const stems = {};
  for (const [id, cfg] of Object.entries(def.stems)) {
    let x = cfg.fx ? cfg.fx(s[id]) : s[id];
    x = wrapLoop(x, N);
    const r = rms(x) || 1;
    for (let i = 0; i < N; i++) x[i] *= cfg.level / r;
    stems[id] = x;
  }
  // mix = exact sum of stems; one shared normalisation gain keeps mix == Σ stems
  const mix = new Float32Array(N);
  for (const x of Object.values(stems)) for (let i = 0; i < N; i++) mix[i] += x[i];
  if (!mix.every(Number.isFinite)) throw new Error(`${def.id}: non-finite samples in mix`);
  const g = 0.89 / (peak(mix) || 1);
  for (let i = 0; i < N; i++) mix[i] *= g;
  for (const x of Object.values(stems)) for (let i = 0; i < N; i++) x[i] *= g;

  const dir = join(OUT_AUDIO, def.id);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const base = `audio/tracks/${def.id}`;
  const write = (name, x, kbps) => {
    const mp3 = encodeMp3(x, kbps);
    writeFileSync(join(dir, name), mp3);
    return { path: `${base}/${name}`, bytes: mp3.length, onsetSec: Number(onsetSec(x).toFixed(5)), kbps, samples: x.length };
  };
  const mixFile = write('mix.mp3', mix, MIX_KBPS);
  const stemFiles = [];
  if (def.exportStems) {
    for (const [id, cfg] of Object.entries(def.stems)) {
      const f = write(`${id}.mp3`, stems[id], STEM_KBPS);
      stemFiles.push({ id, label: cfg.label, role: cfg.role, file: f.path, bytes: f.bytes, onsetSec: f.onsetSec });
    }
  }
  const meta = {
    id: def.id,
    title: def.title,
    genre: def.genre,
    mood: def.mood,
    key: def.key,
    mode: def.mode,
    bpm: def.bpm,
    timeSignature: [def.beatsPerBar, 4],
    feel: def.feel,
    swingRatio: def.swing ?? def.swing16 ?? 0.5,
    durationSec: Number(durationSec.toFixed(6)),
    bars,
    downbeatOffsetSec: 0,
    chords: chordTimeline(def.progression, def.beatsPerBar),
    difficulty: def.difficulty,
    skillLevel: def.skillLevel,
    instrumentFocus: def.instrumentFocus,
    tags: def.tags,
    description: def.description,
    scales: def.scales,
    tips: def.tips,
    arrangement: Object.values(def.stems).map((c) => c.label),
    mix: { file: mixFile.path, bytes: mixFile.bytes, onsetSec: mixFile.onsetSec },
    // measured on the final mix (pre-encoding); the app uses it to level-match tracks
    loudness: { rms: Number(rms(mix).toFixed(4)), peak: Number(peak(mix).toFixed(4)) },
    stems: stemFiles,
    sampleRate: SR,
    license: LICENSE,
    cover: def.cover,
  };
  const total = mixFile.bytes + stemFiles.reduce((a, f) => a + f.bytes, 0);
  console.log(
    `${def.id.padEnd(24)} ${def.bpm} BPM ${def.beatsPerBar}/4 ${String(bars).padStart(2)} bars ${durationSec.toFixed(2).padStart(6)} s  mix ${prettyKb(mixFile.bytes)}${stemFiles.length ? `  + ${stemFiles.length} stems` : ''}  total ${prettyKb(total)}  peak-rms: ${Object.entries(stems)
      .map(([k, x]) => `${k}=${rms(x).toFixed(3)}`)
      .join(' ')}`,
  );
  return { meta, total };
}

mkdirSync(OUT_AUDIO, { recursive: true });
let grand = 0;
const metas = [];
for (const def of TRACKS) {
  const { meta, total } = buildTrack(def);
  metas.push(meta);
  grand += total;
}

const header = `/* AUTO-GENERATED by scripts/generate-backing-tracks.mjs — do not edit by hand. Re-run \`npm run gen:tracks\`. */
import type { BackingTrack } from '@/services/backing-tracks/types';

export const GENERATED_TRACKS: BackingTrack[] = `;
mkdirSync(dirname(OUT_META), { recursive: true });
writeFileSync(OUT_META, `${header}${JSON.stringify(metas, null, 2)};\n`);

console.log(`\n${metas.length} tracks, ${metas.filter((m) => m.stems.length).length} with stems — total audio ${(grand / 1024 / 1024).toFixed(2)} MB`);
console.log(`metadata → ${OUT_META}`);
