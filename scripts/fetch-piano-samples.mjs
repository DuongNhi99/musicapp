// Downloads a subset of the Salamander Grand Piano samples (CC-BY 3.0,
// Alexander Holm) as redistributed by the Tone.js project, into public/samples/piano.
// One sample every minor third; Tone.Sampler pitch-shifts the notes in between.
import { mkdir, writeFile, access } from 'node:fs/promises';
const BASE = 'https://tonejs.github.io/audio/salamander/';
const OUT = new URL('../public/samples/piano/', import.meta.url);
const names = ['A0'];
for (let o = 1; o <= 7; o++) names.push(`C${o}`, `Ds${o}`, `Fs${o}`, `A${o}`);
names.push('C8');
await mkdir(OUT, { recursive: true });
for (const n of names) {
  const dest = new URL(`${n}.mp3`, OUT);
  try { await access(dest); continue; } catch {}
  const res = await fetch(`${BASE}${n}.mp3`);
  if (!res.ok) throw new Error(`${n}: HTTP ${res.status}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  console.log('fetched', n);
}
console.log(`done: ${names.length} samples`);
