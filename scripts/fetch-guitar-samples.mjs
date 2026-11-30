// Downloads a subset of the classical-guitar samples from the tonejs-instruments
// collection (github.com/nbrosowsky/tonejs-instruments, samples CC-BY 3.0),
// which were edited from the University of Iowa Electronic Music Studios
// "Musical Instrument Samples" guitar (Raimundo 118) — usable "for any
// projects, without restrictions". One sample every minor third; Tone.Sampler
// repitches the notes in between. Output: public/samples/guitar-nylon/
import { mkdir, writeFile, access } from 'node:fs/promises';
const BASE = 'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/guitar-acoustic/';
const OUT = new URL('../public/samples/guitar-nylon/', import.meta.url);
const NAMES = ['E2', 'G2', 'As2', 'Cs3', 'E3', 'G3', 'As3', 'Cs4', 'E4', 'G4', 'As4', 'Cs5', 'D5'];
await mkdir(OUT, { recursive: true });
for (const n of NAMES) {
  const dest = new URL(`${n}.mp3`, OUT);
  try { await access(dest); continue; } catch {}
  const res = await fetch(`${BASE}${n}.mp3`);
  if (!res.ok) throw new Error(`${n}: HTTP ${res.status}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  console.log('fetched', n);
}
console.log(`done: ${NAMES.length} samples`);
