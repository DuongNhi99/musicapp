import { trackKey, type PlaybackNote } from '@/services/notation/types';

export interface WaitPoint {
  beat: number;
  /** untransposed */
  notes: number[];
}

/** What the user is responsible for playing. */
export interface UserPart {
  /** tracks (`part:staff`) the user plays */
  userTracks: ReadonlySet<string>;
  /** semitones between the written and the sounding pitch */
  transpose: number;
  /**
   * sounding MIDI notes that exist on the user's instrument, or null when it can
   * play anything. A lyre has no string for most accidentals: such notes are
   * played by the app instead of being waited for or scored.
   */
  playable: ReadonlySet<number> | null;
}

export function isUserNote(n: PlaybackNote, u: UserPart): boolean {
  return u.userTracks.has(trackKey(n)) && (!u.playable || u.playable.has(n.midi + u.transpose));
}

/** Beats at which Wait mode stops, with the notes it expects there. */
export function buildWaitPoints(notes: readonly PlaybackNote[], u: UserPart): WaitPoint[] {
  const map = new Map<number, Set<number>>();
  for (const n of notes) {
    if (!isUserNote(n, u)) continue;
    const key = Math.round(n.startBeat * 1000) / 1000;
    let s = map.get(key);
    if (!s) map.set(key, (s = new Set()));
    s.add(n.midi);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([beat, s]) => ({ beat, notes: [...s].sort((a, b) => a - b) }));
}
