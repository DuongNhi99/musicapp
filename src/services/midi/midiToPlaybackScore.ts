import { Midi } from '@tonejs/midi';
import type { MeasureInfo, PartInfo, PlaybackNote, PlaybackScore, TempoEvent } from '@/services/notation/types';
import { tr } from '@/i18n';

/**
 * Standard MIDI File → PlaybackScore. MIDI has no engraving information
 * (no clefs, spelling, voices or beaming), so these scores are shown as a
 * piano roll, never as fake notation. Each non-empty track becomes a part
 * with a single "staff"; percussion (channel 10) tracks are skipped.
 */
export function midiToPlaybackScore(data: ArrayBuffer | Uint8Array, fallbackTitle = 'MIDI file'): PlaybackScore {
  let midi: Midi;
  try {
    midi = new Midi(data);
  } catch (e) {
    throw new Error(tr('Could not read this MIDI file{value}', { value: e instanceof Error ? `: ${e.message}` : '.' }));
  }
  const ppq = midi.header.ppq || 480;
  const toBeats = (ticks: number) => Math.round((ticks / ppq) * 1e6) / 1e6;
  const warnings: string[] = [];

  const parts: PartInfo[] = [];
  const notes: PlaybackNote[] = [];
  let skippedDrums = false;
  midi.tracks.forEach((track) => {
    if (!track.notes.length) return;
    if (track.instrument.percussion || track.channel === 9) {
      skippedDrums = true;
      return;
    }
    const part = parts.length;
    parts.push({
      id: `T${part + 1}`,
      name: track.name?.trim() || track.instrument.name || tr('Track {part}', { part: part + 1 }),
      staves: [{ number: 1, clef: 'none', isTab: false }],
      isGrandStaff: false,
      program: track.instrument.number,
    });
    for (const n of track.notes) {
      if (n.durationTicks <= 0) continue;
      notes.push({
        startBeat: toBeats(n.ticks),
        durationBeats: toBeats(n.durationTicks),
        midi: n.midi,
        velocity: Math.max(0.1, Math.min(1, n.velocity)),
        part,
        staff: 1,
        voice: '1',
        measureIndex: 0, // filled below
      });
    }
  });
  if (skippedDrums) warnings.push(tr('Percussion (channel 10) tracks are not played.'));
  if (!notes.length) throw new Error(tr('This MIDI file contains no playable notes.'));
  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  // tempo map (quarter-note bpm)
  const tempos: TempoEvent[] = [];
  for (const t of midi.header.tempos) {
    const beat = toBeats(t.ticks);
    const last = tempos[tempos.length - 1];
    if (last && Math.abs(last.beat - beat) < 1e-6) last.bpm = t.bpm;
    else tempos.push({ beat, bpm: t.bpm });
  }
  if (!tempos.length || tempos[0].beat > 0) tempos.unshift({ beat: 0, bpm: 120 });
  tempos.forEach((t) => (t.bpm = Math.round(t.bpm * 100) / 100));

  // measures from time signatures
  const lastEnd = Math.max(...notes.map((n) => n.startBeat + n.durationBeats));
  const sigs = midi.header.timeSignatures
    .map((s) => ({ beat: toBeats(s.ticks), sig: [s.timeSignature[0] || 4, s.timeSignature[1] || 4] as [number, number] }))
    .sort((a, b) => a.beat - b.beat);
  if (!sigs.length || sigs[0].beat > 0) sigs.unshift({ beat: 0, sig: [4, 4] });
  const fifths = keyToFifths(midi.header.keySignatures[0]?.key, midi.header.keySignatures[0]?.scale);
  const measures: MeasureInfo[] = [];
  let beat = 0;
  let si = 0;
  while (beat < lastEnd - 1e-6 || measures.length === 0) {
    while (si + 1 < sigs.length && sigs[si + 1].beat <= beat + 1e-6) si++;
    const sig = sigs[si].sig;
    let len = (sig[0] * 4) / sig[1];
    // a time-signature change landing mid-measure shortens this one
    const next = sigs[si + 1];
    if (next && next.beat < beat + len - 1e-6) len = next.beat - beat;
    measures.push({ index: measures.length, number: String(measures.length + 1), startBeat: beat, lengthBeats: len, timeSig: [...sig], fifths });
    beat = Math.round((beat + len) * 1e6) / 1e6;
    if (measures.length > 5000) break;
  }
  let mi = 0;
  for (const n of notes) {
    while (mi + 1 < measures.length && measures[mi + 1].startBeat <= n.startBeat + 1e-6) mi++;
    n.measureIndex = mi;
  }

  return {
    title: midi.name?.trim() || fallbackTitle,
    source: 'midi',
    parts,
    notes,
    measures,
    tempos,
    chords: [],
    totalBeats: beat,
    hasTab: false,
    warnings,
  };
}

const MAJOR_FIFTHS: Record<string, number> = { Cb: -7, Gb: -6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7 };

function keyToFifths(key?: string, scale?: string): number {
  if (!key) return 0;
  const f = MAJOR_FIFTHS[key];
  if (f === undefined) return 0;
  return scale === 'minor' ? Math.max(-7, Math.min(7, f - 3)) : f;
}
