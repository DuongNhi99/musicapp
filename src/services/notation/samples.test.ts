import { describe, expect, it } from 'vitest';
import { Midi } from '@tonejs/midi';
import { parseMusicXml } from './musicxml';
import { midiToPlaybackScore } from '@/services/midi/midiToPlaybackScore';
import { SAMPLE_SCORES } from '@/features/sheet-player/catalog';
import { countPlayable, lyreStrings } from '@/utils/music/lyre';
import { placeNotes } from '@/utils/music/violin';

// Vite/Vitest resolve these at build time (no Node fs needed in app-typed code).
const xmlFiles = import.meta.glob('/public/sheet/*.musicxml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const allFiles = import.meta.glob('/public/sheet/*', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

describe('bundled sample scores', () => {
  it('every catalog entry points at an existing file', () => {
    const names = Object.keys(allFiles).map((p) => p.replace('/public', ''));
    for (const s of SAMPLE_SCORES) expect(names, s.file).toContain(s.file);
  });

  it('every MusicXML sample parses into a sensible PlaybackScore', () => {
    const entries = Object.entries(xmlFiles);
    expect(entries.length).toBeGreaterThanOrEqual(5);
    for (const [file, xml] of entries) {
      const s = parseMusicXml(xml);
      expect(s.notes.length, file).toBeGreaterThan(8);
      // written bars (performance order may repeat some of them)
      const written = new Set(s.measures.map((m) => m.writtenIndex ?? m.index));
      expect(written.size, file).toBe(file.includes('guitar') ? 4 : file.includes('scarborough') ? 17 : file.includes('twinkle') ? 12 : 8);
      expect(s.warnings, file).toEqual([]);
      expect(s.tempos[0].bpm, file).toBeGreaterThan(40);
      expect(s.chords.length, file).toBeGreaterThan(0);
      // every note lies inside its measure and inside the score
      for (const n of s.notes) {
        const m = s.measures[n.measureIndex];
        expect(n.startBeat).toBeGreaterThanOrEqual(m.startBeat);
        expect(n.startBeat).toBeLessThan(m.startBeat + m.lengthBeats);
        expect(n.startBeat + n.durationBeats).toBeLessThanOrEqual(s.totalBeats + 1e-6);
      }
    }
  });

  it('Ode to Joy is a grand staff in G major at 100 bpm', () => {
    const s = parseMusicXml(xmlFiles['/public/sheet/ode-to-joy.musicxml']);
    expect(s.title).toBe('Ode to Joy');
    expect(s.parts[0].isGrandStaff).toBe(true);
    expect(s.measures[0].fifths).toBe(1);
    expect(s.tempos).toEqual([{ beat: 0, bpm: 100 }]);
    expect(s.notes.filter((n) => n.staff === 1).slice(0, 4).map((n) => n.midi)).toEqual([71, 71, 72, 74]);
    expect(s.notes.some((n) => n.staff === 2)).toBe(true);
    expect(s.totalBeats).toBe(32);
  });

  it('Stepping Stones merges its tie across the barline', () => {
    const s = parseMusicXml(xmlFiles['/public/sheet/c-major-steps.musicxml']);
    const d = s.notes.find((n) => n.midi === 62 && n.measureIndex === 3 && n.startBeat === 14);
    expect(d?.durationBeats).toBe(3);
  });

  it('Scarborough Fair is fully playable on a 16-string lyre in standard tuning', () => {
    const s = parseMusicXml(xmlFiles['/public/sheet/scarborough-fair.musicxml']);
    expect(s.measures[0].timeSig).toEqual([3, 4]);
    expect(s.parts[0].program).toBe(46);
    const midis = s.notes.map((n) => n.midi);
    expect(countPlayable(midis, lyreStrings('16'))).toBe(midis.length);
  });

  it('Twinkle stays on the violin A and E strings in 1st position', () => {
    const s = parseMusicXml(xmlFiles['/public/sheet/twinkle-violin.musicxml']);
    expect(s.parts[0].program).toBe(40);
    for (const n of s.notes) {
      const h = placeNotes([n.midi]);
      expect(h.position.id).toBe('1');
      expect(h.places[0].string).toBeGreaterThanOrEqual(2);
    }
  });

  it('Minuet is in 3/4 and the guitar etude carries TAB', () => {
    const minuet = parseMusicXml(xmlFiles['/public/sheet/minuet-in-g.musicxml']);
    expect(minuet.measures[0].timeSig).toEqual([3, 4]);
    // 8 written bars of 3/4, the whole section repeated (|: … :|) → 16 played bars
    expect(minuet.totalBeats).toBe(48);
    expect(minuet.measures.map((m) => m.writtenIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
    expect(minuet.measures[8].pass).toBe(2);
    const g = parseMusicXml(xmlFiles['/public/sheet/guitar-arpeggio-etude.musicxml']);
    expect(g.hasTab).toBe(true);
    expect(g.notes.every((n) => n.tab && n.staff === 1)).toBe(true);
    expect(g.parts[0].staves[1].tuning).toEqual([40, 45, 50, 55, 59, 64]);
    // string/fret must agree with the pitch for standard tuning
    const tuning = g.parts[0].staves[1].tuning!;
    for (const n of g.notes) expect(tuning[tuning.length - n.tab!.string] + n.tab!.fret).toBe(n.midi);
  });
});

describe('midiToPlaybackScore', () => {
  it('converts tracks, tempo and time signatures', () => {
    const midi = new Midi();
    midi.header.setTempo(90);
    midi.header.timeSignatures.push({ ticks: 0, timeSignature: [3, 4], measures: 0 });
    midi.header.update();
    const ppq = midi.header.ppq;
    const t = midi.addTrack();
    t.name = 'Lead';
    t.addNote({ midi: 60, ticks: 0, durationTicks: ppq, velocity: 0.8 });
    t.addNote({ midi: 64, ticks: ppq * 4, durationTicks: ppq * 2, velocity: 0.5 });
    const drums = midi.addTrack();
    drums.channel = 9;
    drums.addNote({ midi: 36, ticks: 0, durationTicks: ppq });
    const s = midiToPlaybackScore(midi.toArray(), 'fallback');
    expect(s.source).toBe('midi');
    expect(s.parts.map((p) => p.name)).toEqual(['Lead']);
    expect(s.tempos[0].bpm).toBe(90);
    expect(s.notes.map((n) => [n.midi, n.startBeat, n.durationBeats, n.measureIndex])).toEqual([
      [60, 0, 1, 0],
      [64, 4, 2, 1],
    ]);
    expect(s.measures.map((m) => m.startBeat)).toEqual([0, 3]);
    expect(s.warnings.join(' ')).toMatch(/Percussion/);
  });

  it('rejects garbage', () => {
    expect(() => midiToPlaybackScore(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});
