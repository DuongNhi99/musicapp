import type { BackingTrack, PlayAlongInstrument, StemRole, TrackDifficulty, TrackInstrument } from '@/services/backing-tracks/types';
import type { FocusInstrument, SkillLevel } from '@/stores/settingsStore';
import { GENERATED_TRACKS } from './tracks.generated';
import { tr } from '@/i18n';
import { localize } from '@/i18n/localize';
import { nameOf } from '@/i18n/names';

/**
 * MUSORA demo backing-track library.
 *
 * All tracks are original compositions synthesised by
 * `scripts/generate-backing-tracks.mjs`; their metadata (BPM, key, time
 * signature, bars, chord timeline, downbeat) is emitted by the same script that
 * renders the audio, so it is exact. License: see public/audio/tracks/LICENSE.md.
 */
export const TRACKS: BackingTrack[] = localize(GENERATED_TRACKS);

const byId = new Map(TRACKS.map((t) => [t.id, t]));

export function getTrack(id: string | null | undefined): BackingTrack | undefined {
  return id ? byId.get(id) : undefined;
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

export const GENRES = uniq(TRACKS.map((t) => t.genre)).sort();
export const MOODS = uniq(TRACKS.map((t) => t.mood)).sort();
export const KEYS = uniq(TRACKS.map((t) => `${t.key} ${t.mode}`)).sort();
export const TIME_SIGNATURES = uniq(TRACKS.map((t) => `${t.timeSignature[0]}/${t.timeSignature[1]}`)).sort();
export const DIFFICULTIES: TrackDifficulty[] = ['Easy', 'Medium', 'Hard'];
export const SKILL_LEVELS: SkillLevel[] = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'];
export const INSTRUMENTS: { id: TrackInstrument; label: string }[] = [
  { id: 'guitar', label: tr('Guitar') },
  { id: 'piano', label: tr('Piano / keys') },
  { id: 'bass', label: tr('Bass') },
  { id: 'drums', label: tr('Drums') },
  { id: 'vocals', label: tr('Vocals') },
];
export const BPM_RANGE: [number, number] = [Math.min(...TRACKS.map((t) => t.bpm)), Math.max(...TRACKS.map((t) => t.bpm))];

export const PLAY_ALONG_INSTRUMENTS: { id: PlayAlongInstrument; label: string; stemRoles: StemRole[] }[] = [
  { id: 'guitar', label: tr('Guitar'), stemRoles: ['guitar'] },
  { id: 'piano', label: tr('Piano / keys'), stemRoles: ['keys'] },
  { id: 'bass', label: tr('Bass'), stemRoles: ['bass'] },
  { id: 'drums', label: tr('Drums'), stemRoles: ['drums'] },
  { id: 'vocals', label: tr('Vocals'), stemRoles: [] },
];

/** Map the user's focus instrument (settings) to the track instrument vocabulary. */
export function focusToTrackInstrument(f: FocusInstrument): TrackInstrument {
  switch (f) {
    case 'piano':
      return 'piano';
    case 'guitar':
    case 'ukulele':
      return 'guitar';
    case 'bass':
      return 'bass';
    case 'drums':
      return 'drums';
    case 'voice':
      return 'vocals';
    default:
      return 'any';
  }
}

const SKILL_RANK: Record<SkillLevel, number> = { Beginner: 0, Basic: 1, Intermediate: 2, Advanced: 3, Expert: 4 };

/**
 * Simple, explainable recommendation: tracks featuring the user's focus
 * instrument, ranked by closeness to their skill level.
 */
export function recommendTracks(focus: FocusInstrument, skill: SkillLevel, limit = 4): { track: BackingTrack; reason: string }[] {
  const inst = focusToTrackInstrument(focus);
  const scored = TRACKS.map((t) => {
    const instMatch = inst === 'any' || t.instrumentFocus.includes(inst) || t.instrumentFocus.includes('any');
    const gap = Math.abs(SKILL_RANK[t.skillLevel] - SKILL_RANK[skill]);
    const score = (instMatch ? 0 : 3) + gap;
    const reason = [instMatch && inst !== 'any' ? tr('Good for {instrument}', { instrument: nameOf(inst).toLowerCase() }) : null, gap === 0 ? tr('{level} level', { level: tr(skill) }) : gap === 1 ? tr('Close to your level') : null].filter(Boolean).join(' · ') || tr('Try something new');
    return { track: t, score, reason };
  });
  return scored
    .sort((a, b) => a.score - b.score || a.track.title.localeCompare(b.track.title))
    .slice(0, limit)
    .map(({ track, reason }) => ({ track, reason }));
}
