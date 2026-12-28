import type { BackingTrack, ChordEvent } from './types';
import { keyName } from '@/utils/music/keys';

/**
 * Pure track-time helpers. "Track time" is musical time in seconds at 100 %
 * speed, measured from the start of the rendered loop (bar 1 starts at
 * `downbeatOffsetSec`). The playback service maps audio-clock time ↔ track
 * time; everything visual (beat, bar, chord) is derived from track time.
 */

export interface LoopRegion {
  start: number;
  end: number;
}

export const beatSec = (t: Pick<BackingTrack, 'bpm'>) => 60 / t.bpm;
export const barSec = (t: Pick<BackingTrack, 'bpm' | 'timeSignature'>) => (60 / t.bpm) * t.timeSignature[0];

export function barStartSec(track: BackingTrack, bar: number): number {
  return track.downbeatOffsetSec + bar * barSec(track);
}

export interface BeatInfo {
  /** 0-based bar index (negative before the first downbeat) */
  bar: number;
  /** 0-based beat in bar */
  beat: number;
  /** 0..1 progress through the current beat */
  beatFrac: number;
}

export function beatInfoAt(track: BackingTrack, t: number): BeatInfo {
  const b = (t - track.downbeatOffsetSec) / beatSec(track);
  const n = Math.floor(b + 1e-9);
  const bpb = track.timeSignature[0];
  return { bar: Math.floor(n / bpb), beat: ((n % bpb) + bpb) % bpb, beatFrac: b - n };
}

export function chordStartSec(track: BackingTrack, ev: ChordEvent): number {
  return barStartSec(track, ev.startBar) + ev.startBeat * beatSec(track);
}

export function chordEndSec(track: BackingTrack, ev: ChordEvent): number {
  return chordStartSec(track, ev) + ev.durationBeats * beatSec(track);
}

/** Index of the chord sounding at track time t (−1 if none). */
export function chordIndexAt(track: BackingTrack, t: number): number {
  for (let i = track.chords.length - 1; i >= 0; i--) {
    if (t + 1e-6 >= chordStartSec(track, track.chords[i])) return t < chordEndSec(track, track.chords[i]) ? i : -1;
  }
  return -1;
}

/** Start of the bar containing t (clamped to ≥ 0). */
export function snapToBar(track: BackingTrack, t: number): number {
  const bar = Math.floor((t - track.downbeatOffsetSec) / barSec(track) + 1e-6);
  return Math.max(0, barStartSec(track, bar));
}

/** Nearest beat to t. */
export function snapToBeat(track: BackingTrack, t: number): number {
  const b = Math.round((t - track.downbeatOffsetSec) / beatSec(track));
  return Math.max(0, track.downbeatOffsetSec + b * beatSec(track));
}

/**
 * Map an unwrapped playhead ("raw" = anchorPos + elapsed × rate) into track
 * time, following native AudioBufferSourceNode loop semantics: playback runs
 * until loop.end, then jumps back to loop.start (even if it began before start).
 */
export function wrapRaw(raw: number, loop: LoopRegion | null): number {
  if (!loop || raw < loop.end) return raw;
  const len = loop.end - loop.start;
  if (len <= 0) return loop.start;
  return loop.start + ((raw - loop.start) % len);
}

/** How many times the playhead has jumped back to loop.start by `raw`. */
export function wrapCount(raw: number, loop: LoopRegion | null): number {
  if (!loop || raw < loop.end) return 0;
  const len = loop.end - loop.start;
  return Math.floor((raw - loop.end) / len) + 1;
}

export interface RawSegment {
  /** raw coordinate where the segment starts */
  rawStart: number;
  rawEnd: number;
  /** track time at rawStart */
  trackStart: number;
}

/** Split a raw interval at loop boundaries into continuous track-time segments. */
export function splitAtWraps(raw0: number, raw1: number, loop: LoopRegion | null): RawSegment[] {
  if (raw1 <= raw0) return [];
  if (!loop) return [{ rawStart: raw0, rawEnd: raw1, trackStart: raw0 }];
  const out: RawSegment[] = [];
  const len = loop.end - loop.start;
  let r = raw0;
  let guard = 0;
  while (r < raw1 && guard++ < 1000) {
    let boundary: number;
    if (r < loop.end) boundary = loop.end;
    else boundary = loop.end + (wrapCount(r, loop)) * len;
    const e = Math.min(raw1, boundary);
    out.push({ rawStart: r, rawEnd: e, trackStart: wrapRaw(r, loop) });
    r = e;
  }
  return out;
}

/** Raw coordinates of loop boundaries (jump points) inside [raw0, raw1). */
export function wrapPointsIn(raw0: number, raw1: number, loop: LoopRegion | null): { raw: number; count: number }[] {
  if (!loop || raw1 <= loop.end) return [];
  const len = loop.end - loop.start;
  if (len <= 0) return [];
  const out: { raw: number; count: number }[] = [];
  let k = Math.max(0, Math.ceil((raw0 - loop.end) / len - 1e-9));
  for (; ; k++) {
    const r = loop.end + k * len;
    if (r >= raw1) break;
    if (r >= raw0) out.push({ raw: r, count: k + 1 });
  }
  return out;
}

export function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatTimeSignature(track: Pick<BackingTrack, 'timeSignature'>): string {
  return `${track.timeSignature[0]}/${track.timeSignature[1]}`;
}

/** Display key with ♭/♯ glyphs, e.g. "B♭ major". */
export function formatKey(track: Pick<BackingTrack, 'key' | 'mode'>): string {
  return keyName(prettyNote(track.key), track.mode);
}

export function prettyNote(s: string): string {
  return s.replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯');
}

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_PC: Record<string, number> = Object.fromEntries([...SHARP.map((n, i) => [n, i]), ...FLAT.map((n, i) => [n, i])]);
const FLAT_MAJOR = new Set([1, 3, 5, 8, 10]);
const FLAT_MINOR = new Set([0, 2, 3, 5, 7, 10]);

function keyPrefersFlats(pc: number, mode: 'major' | 'minor') {
  return mode === 'major' ? FLAT_MAJOR.has(pc) : FLAT_MINOR.has(pc);
}

/** Key name after transposing by `semitones` (spelled for the new key). */
export function transposeKey(key: string, mode: 'major' | 'minor', semitones: number): string {
  const pc = (((NOTE_PC[key] ?? 0) + semitones) % 12 + 12) % 12;
  return (keyPrefersFlats(pc, mode) ? FLAT : SHARP)[pc];
}

/** Chord symbol after transposing (root only; quality unchanged). */
export function transposeChord(symbol: string, semitones: number, key: string, mode: 'major' | 'minor'): string {
  if (!semitones) return symbol;
  const m = /^([A-G](?:#|b)?)(.*)$/.exec(symbol);
  if (!m) return symbol;
  const newKeyPc = (((NOTE_PC[key] ?? 0) + semitones) % 12 + 12) % 12;
  const pc = (((NOTE_PC[m[1]] ?? 0) + semitones) % 12 + 12) % 12;
  return (keyPrefersFlats(newKeyPc, mode) ? FLAT : SHARP)[pc] + m[2];
}

/** Pretty chord symbol: Bbmaj7 → B♭maj7, A7b9 → A7♭9, B7#9 → B7♯9. */
export function prettyChord(s: string): string {
  return s.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯').replace(/b(\d)/g, '♭$1').replace(/#(\d)/g, '♯$1');
}
