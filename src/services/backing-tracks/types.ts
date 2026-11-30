import type { SkillLevel } from '@/stores/settingsStore';

export type TrackDifficulty = 'Easy' | 'Medium' | 'Hard';
export type TrackInstrument = 'guitar' | 'piano' | 'bass' | 'drums' | 'vocals' | 'any';
export type PlayAlongInstrument = Exclude<TrackInstrument, 'any'>;
export type StemRole = 'drums' | 'bass' | 'keys' | 'guitar' | 'pad';

export interface ChordEvent {
  symbol: string;
  /** 0-based bar index */
  startBar: number;
  /** 0-based beat within the bar */
  startBeat: number;
  durationBeats: number;
}

export interface AudioFileRef {
  /** path relative to the site root (no leading slash), e.g. audio/tracks/x/mix.mp3 */
  file: string;
  bytes: number;
  /**
   * Exact time of the first strong transient in the rendered (pre-encoding) PCM.
   * Used to measure and compensate MP3 encoder/decoder delay at load time.
   */
  onsetSec: number;
}

export interface StemFile extends AudioFileRef {
  id: string;
  label: string;
  role: StemRole;
}

export interface TrackCover {
  from: string;
  to: string;
  accent: string;
  motif: 'waves' | 'rain' | 'stripes' | 'sun' | 'circles' | 'zigzag' | 'hills';
}

export interface BackingTrack {
  id: string;
  title: string;
  genre: string;
  mood: string;
  key: string;
  mode: 'major' | 'minor';
  bpm: number;
  /** [beats per bar, beat unit] */
  timeSignature: [number, number];
  feel: string;
  swingRatio: number;
  /** Musical length (exact loop length) in seconds. */
  durationSec: number;
  bars: number;
  /** Time of bar 1, beat 1 in track time. */
  downbeatOffsetSec: number;
  chords: ChordEvent[];
  difficulty: TrackDifficulty;
  skillLevel: SkillLevel;
  instrumentFocus: TrackInstrument[];
  tags: string[];
  description: string;
  scales: string[];
  tips: Record<PlayAlongInstrument, string>;
  /** Instruments heard in the arrangement (present in the mix). */
  arrangement: string[];
  mix: AudioFileRef;
  /** Measured on the rendered mix (linear, 0..1); used for playback level matching. */
  loudness: { rms: number; peak: number };
  /** Real isolated stems. Empty → full mix only. */
  stems: StemFile[];
  sampleRate: number;
  license: string;
  cover: TrackCover;
}
