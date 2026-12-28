import { trackKey, type PlaybackScore } from '@/services/notation/types';
import type { PracticeMode } from './prefs';
import { tr } from '@/i18n';

export interface PlayerSettings {
  mode: PracticeMode;
  speed: number;
  tempoOverride: number | null;
  transpose: number;
  countIn: 0 | 1 | 2;
  metronome: boolean;
  follow: boolean;
  loopOn: boolean;
  loop: { from: number; to: number };
  /** track keys the user plays (muted in the audio) */
  userTracks: string[];
  waitForNotes: boolean;
  /** real-time scoring of the user's part (Challenge mode) */
  challenge: boolean;
}

export interface TrackOption {
  key: string;
  label: string;
  hand?: 'right' | 'left';
  noteCount: number;
}

/** Audio "tracks" (part × staff) that actually contain notes, with human labels. */
export function scoreTracks(score: PlaybackScore): TrackOption[] {
  const counts = new Map<string, number>();
  for (const n of score.notes) counts.set(trackKey(n), (counts.get(trackKey(n)) ?? 0) + 1);
  const out: TrackOption[] = [];
  score.parts.forEach((p, pi) => {
    for (const st of p.staves) {
      const key = `${pi}:${st.number}`;
      const noteCount = counts.get(key);
      if (!noteCount) continue;
      if (p.isGrandStaff) {
        const right = st.number === 1;
        out.push({ key, label: `${score.parts.length > 1 ? `${p.name} – ` : ''}${right ? tr('Right hand (treble)') : tr('Left hand (bass)')}`, hand: right ? 'right' : 'left', noteCount });
      } else {
        const multi = p.staves.filter((s) => counts.get(`${pi}:${s.number}`)).length > 1;
        out.push({ key, label: multi ? tr('{name} (staff {number})', { name: p.name, number: st.number }) : p.name, noteCount });
      }
    }
  });
  return out;
}

export const MODE_INFO: Record<PracticeMode, { label: string; help: string }> = {
  listen: { label: tr('Listen'), help: tr('Plays every part. The view stays put so you can read freely.') },
  follow: { label: tr('Follow'), help: tr('Plays with the cursor, measure highlight and auto-scroll following along.') },
  slow: { label: tr('Slow'), help: tr('Same as Follow at 60 % speed. Adjust the speed slider any time.') },
  loop: { label: tr('Loop'), help: tr('Repeats the A–B measure range. Pick the range below or click measures.') },
  wait: { label: tr('Wait'), help: tr('Playback stops at each of your notes until you play the right pitches on the instrument below (or your computer keys).') },
  challenge: { label: tr('Challenge'), help: tr('Play your part in time while the rest plays on — no waiting. Each note is scored for pitch and timing (±150 ms).') },
};

/** Applying a mode is a preset over the individual settings, which stay editable. */
export function applyMode(mode: PracticeMode, s: PlayerSettings, ctx: { currentMeasure: number; measureCount: number; tracks: TrackOption[] }): Partial<PlayerSettings> {
  switch (mode) {
    case 'listen':
      return { mode, challenge: false, follow: false, waitForNotes: false, loopOn: false, speed: s.mode === 'slow' ? 1 : s.speed };
    case 'follow':
      return { mode, challenge: false, follow: true, waitForNotes: false, loopOn: false, speed: s.mode === 'slow' ? 1 : s.speed };
    case 'slow':
      return { mode, challenge: false, follow: true, waitForNotes: false, speed: 0.6 };
    case 'loop': {
      const from = Math.min(ctx.currentMeasure, ctx.measureCount - 1);
      const keep = s.loop.to > s.loop.from && s.loop.to < ctx.measureCount;
      return { mode, challenge: false, follow: true, waitForNotes: false, loopOn: true, loop: keep ? s.loop : { from, to: Math.min(ctx.measureCount - 1, from + 1) } };
    }
    case 'wait': {
      // the user must play something: default to every track if none chosen
      const userTracks = s.userTracks.length ? s.userTracks : ctx.tracks.map((t) => t.key);
      return { mode, challenge: false, follow: true, waitForNotes: true, userTracks, loopOn: s.loopOn };
    }
    case 'challenge': {
      const userTracks = s.userTracks.length ? s.userTracks : ctx.tracks.map((t) => t.key);
      return { mode, challenge: true, follow: true, waitForNotes: false, userTracks, loopOn: s.loopOn, speed: s.mode === 'slow' ? 1 : s.speed };
    }
  }
}
