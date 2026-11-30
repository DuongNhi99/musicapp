import { Midi } from '@tonejs/midi';

export interface MidiChordInput {
  /** chord tones as MIDI numbers */
  notes: number[];
  /** optional bass note (MIDI) for the bass track */
  bass?: number;
  /** length in beats (quarter notes) */
  beats: number;
  /** chord symbol, written as a marker/lyric-style meta event */
  symbol?: string;
}

export interface ProgressionMidiOptions {
  bpm: number;
  name?: string;
  chords: MidiChordInput[];
  includeBass?: boolean;
  /** General MIDI program for the chord track (0 = Acoustic Grand Piano) */
  chordProgram?: number;
  /** General MIDI program for the bass track (33 = Electric Bass (finger)) */
  bassProgram?: number;
  /** number of times to repeat the progression */
  repeats?: number;
}

/**
 * Build a Standard MIDI File (format 1) with a chord track and an optional
 * bass track. Timing is written in ticks (PPQ from @tonejs/midi, 480) so the
 * file stays exact at any tempo.
 */
export function progressionToMidi(opts: ProgressionMidiOptions): Uint8Array {
  const midi = new Midi();
  // tempo + meter must be set before notes are added
  midi.header.setTempo(opts.bpm);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });
  midi.header.name = opts.name ?? 'Progression';
  const ppq = midi.header.ppq;

  const chordTrack = midi.addTrack();
  chordTrack.name = 'Chords';
  chordTrack.channel = 0;
  chordTrack.instrument.number = opts.chordProgram ?? 0;

  const bassTrack = opts.includeBass ? midi.addTrack() : null;
  if (bassTrack) {
    bassTrack.name = 'Bass';
    bassTrack.channel = 1;
    bassTrack.instrument.number = opts.bassProgram ?? 33;
  }

  const repeats = Math.max(1, opts.repeats ?? 1);
  let tick = 0;
  for (let r = 0; r < repeats; r++) {
    for (const c of opts.chords) {
      const len = Math.round(c.beats * ppq);
      if (c.symbol) midi.header.meta.push({ type: 'marker', text: c.symbol, ticks: tick });
      for (const n of c.notes) chordTrack.addNote({ midi: n, ticks: tick, durationTicks: len - 1, velocity: 0.7 });
      if (bassTrack && c.bass !== undefined) bassTrack.addNote({ midi: c.bass, ticks: tick, durationTicks: len - 1, velocity: 0.8 });
      tick += len;
    }
  }
  midi.header.update();
  return midi.toArray();
}

/** Trigger a browser download of MIDI bytes. */
export function downloadMidi(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.mid') ? filename : `${filename}.mid`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
