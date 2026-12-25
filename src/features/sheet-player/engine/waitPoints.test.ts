import { describe, expect, it } from 'vitest';
import type { PlaybackNote } from '@/services/notation/types';
import { lyreStrings } from '@/utils/music/lyre';
import { buildWaitPoints } from './waitPoints';

const note = (midi: number, startBeat: number, staff = 1): PlaybackNote => ({ midi, startBeat, durationBeats: 1, velocity: 0.8, part: 0, staff, voice: '1', measureIndex: 0 });
const notes = [note(67, 0), note(48, 0, 2), note(66, 1), note(62, 2), note(66, 2), note(69, 3)];
const userTracks = new Set(['0:1']);
const lyre = (key: 'C' | 'G') => new Set(lyreStrings('16', key).map((s) => s.midi));

describe('wait points', () => {
  it('collects the chosen tracks, grouped by beat', () => {
    expect(buildWaitPoints(notes, { userTracks, transpose: 0, playable: null })).toEqual([
      { beat: 0, notes: [67] },
      { beat: 1, notes: [66] },
      { beat: 2, notes: [62, 66] },
      { beat: 3, notes: [69] },
    ]);
  });

  it('never waits for a note the lyre has no string for', () => {
    expect(buildWaitPoints(notes, { userTracks, transpose: 0, playable: lyre('C') })).toEqual([
      { beat: 0, notes: [67] },
      { beat: 2, notes: [62] },
      { beat: 3, notes: [69] },
    ]);
  });

  it('follows retuning and transposition', () => {
    expect(buildWaitPoints(notes, { userTracks, transpose: 0, playable: lyre('G') })).toHaveLength(4);
    // down a fifth, G major lands on the C strings
    expect(buildWaitPoints(notes, { userTracks, transpose: -7, playable: lyre('C') })).toHaveLength(4);
  });

  it('is empty when the user plays nothing', () => {
    expect(buildWaitPoints(notes, { userTracks: new Set(), transpose: 0, playable: null })).toEqual([]);
  });
});
