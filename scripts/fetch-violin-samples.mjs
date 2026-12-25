// Builds public/samples/violin/ from the violin of the tonejs-instruments collection
// (github.com/nbrosowsky/tonejs-instruments, samples CC-BY 3.0), whose source list names
// VSCO 2 Community Edition by Versilian Studios (CC0). The originals are 11-16 s sustained bow strokes;
// each is trimmed, tuned to its nominal pitch, levelled and re-encoded so the set stays
// small enough to precache. Run: node scripts/fetch-violin-samples.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { Mp3Encoder } from '@breezystack/lamejs';
import { PitchDetector } from 'pitchy';

const BASE = 'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/violin/';
const OUT = new URL('../public/samples/violin/', import.meta.url);
// A6 is left out: its bow stroke takes a second to speak
const NAMES = ['G3', 'A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5', 'A5', 'C6', 'E6', 'G6', 'C7'];
const SECONDS = 8;
const FADE = 0.5;
const KBPS = 96;
const TARGET_RMS = 0.16;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freqOf = (n) => 440 * 2 ** (((Number(n[1]) + 1) * 12 + PC[n[0]] - 69) / 12);

/** 16-bit mono PCM only — that is what the collection ships. */
function readWav(b) {
  let sr = 0;
  for (let p = 12; p + 8 <= b.length; ) {
    const id = b.toString('latin1', p, p + 4);
    const len = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      if (b.readUInt16LE(p + 8) !== 1 || b.readUInt16LE(p + 10) !== 1 || b.readUInt16LE(p + 22) !== 16) throw new Error('expected 16-bit mono PCM');
      sr = b.readUInt32LE(p + 12);
    } else if (id === 'data') {
      const n = Math.floor(Math.min(len, b.length - p - 8) / 2);
      return { sr, x: Float32Array.from({ length: n }, (_, i) => b.readInt16LE(p + 8 + i * 2) / 32768) };
    }
    p += 8 + len + (len & 1);
  }
  throw new Error('no audio data');
}

const rms = (x, from, to) => {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i] * x[i];
  return Math.sqrt(s / (to - from));
};

/** Median frequency of the held part (vibrato averages out). */
function pitchOf(x, sr) {
  const det = PitchDetector.forFloat32Array(4096);
  const found = [];
  for (let i = Math.floor(sr / 2); i + 4096 < Math.min(x.length, sr * SECONDS); i += Math.floor(sr * 0.03)) {
    const [f, clarity] = det.findPitch(x.slice(i, i + 4096), sr);
    if (clarity > 0.9) found.push(f);
  }
  return found.sort((a, b) => a - b)[Math.floor(found.length / 2)];
}

/** Read `x` at `rate` × speed (cubic interpolation; the corrections are below 1 %). */
function resample(x, start, rate, n) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = start + i * rate;
    const k = Math.floor(p);
    const t = p - k;
    const [a, b, c, d] = [x[k - 1] ?? 0, x[k] ?? 0, x[k + 1] ?? 0, x[k + 2] ?? 0];
    out[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  return out;
}

function encode(x, sr) {
  const enc = new Mp3Encoder(1, sr, KBPS);
  const chunks = [];
  for (let i = 0; i < x.length; i += 1152) {
    const pcm = Int16Array.from(x.subarray(i, i + 1152), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
    chunks.push(Buffer.from(enc.encodeBuffer(pcm)));
  }
  chunks.push(Buffer.from(enc.flush()));
  return Buffer.concat(chunks);
}

await mkdir(OUT, { recursive: true });
await Promise.all(
  NAMES.map(async (name) => {
    const res = await fetch(`${BASE}${name}.wav`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    const { x, sr } = readWav(Buffer.from(await res.arrayBuffer()));
    // start where the bow has caught the string, so notes speak when played
    const w = Math.floor(sr * 0.005);
    const body = rms(x, Math.floor(sr * 0.5), sr * 3);
    let start = 0;
    while (rms(x, start, start + w) < body * 0.3) start += w;
    const f = pitchOf(x, sr);
    const y = resample(x, start, freqOf(name) / f, sr * SECONDS);
    const gain = Math.min(TARGET_RMS / rms(y, 0, sr * 3), 0.95 / y.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    const fadeIn = Math.floor(sr * 0.008);
    const fadeOut = Math.floor(sr * FADE);
    for (let i = 0; i < y.length; i++) y[i] *= gain * Math.min(1, i / fadeIn, (y.length - i) / fadeOut);
    const mp3 = encode(y, sr);
    await writeFile(new URL(`${name}.mp3`, OUT), mp3);
    console.log(name, `${(1200 * Math.log2(f / freqOf(name))).toFixed(0)} cents corrected, skipped ${((start / sr) * 1000).toFixed(0)} ms, gain ${gain.toFixed(2)}, ${Math.round(mp3.length / 1024)} KB`);
  }),
);
