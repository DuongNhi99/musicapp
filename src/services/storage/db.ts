import Dexie, { type EntityTable } from 'dexie';
import { tr } from '@/i18n';

export type ActivityKind =
  | 'piano'
  | 'guitar'
  | 'bass'
  | 'drums'
  | 'ukulele'
  | 'lyre'
  | 'violin'
  | 'synth'
  | 'tuner'
  | 'metronome'
  | 'rhythm'
  | 'sheet'
  | 'theory'
  | 'ear-training'
  | 'lesson'
  | 'backing-track';

export interface PracticeSession {
  id?: number;
  startedAt: number;
  endedAt: number;
  /** local date YYYY-MM-DD */
  day: string;
  /** seconds of *active* practice (real note/beat activity), not wall time on page */
  seconds: number;
  activity: ActivityKind;
}

export interface ExerciseRecord {
  kind: 'listen-repeat' | 'follow-notes' | 'play-chord' | 'rhythm-tap';
  /** best measured score 0..1 */
  best: number;
  /** most recent score 0..1 */
  last: number;
  /** best score achieved in Challenge mode (no hints) */
  challengeBest?: number;
  attempts: number;
  /** fastest completion in seconds (stopwatch) */
  bestSeconds?: number;
  updatedAt: number;
}

export interface LessonProgress {
  lessonId: string;
  courseId: string;
  status: 'started' | 'completed';
  /** quiz (assessment) score 0..1 when measured */
  score?: number;
  /** interactive exercise results keyed by block index within the lesson (non-indexed field) */
  exercises?: Record<string, ExerciseRecord>;
  completedAt?: number;
  /** where the learner left an unfinished lesson (non-indexed; validated when restored) */
  session?: LessonSession;
  updatedAt: number;
}

/** Position in a step-by-step lesson. Steps are referred to by key. */
export interface LessonSession {
  /** steps in playing order; a missed question is appended again */
  queue: string[];
  pos: number;
  /** question key → right at the first attempt */
  firstTry: Record<string, boolean>;
  /** exercises passed over without a result */
  skipped: string[];
  /** time spent so far */
  seconds: number;
}

/** Spaced-repetition record of one quiz question, written only when it is actually answered. */
export interface QuestionStat {
  /** see `questionKey` in features/academy/session.ts */
  key: string;
  /** repetition step: 0 = missed last time, higher = longer interval */
  box: number;
  /** when it should come back (ms) */
  due: number;
  correct: number;
  wrong: number;
  /** right answers given in reviews and checkpoints (earn XP) */
  reviewCorrect: number;
  updatedAt: number;
}

export interface CourseState {
  courseId: string;
  lastLessonId: string;
  /** lesson reached by passing a jump test: it and everything before it is open */
  unlockedTo?: string;
  /** finished unit checkpoints (unit indices) */
  checkpoints?: number[];
  updatedAt: number;
}

export interface SavedRecording {
  id?: number;
  name: string;
  instrument: string;
  preset: string;
  events: { t: number; type: 'on' | 'off'; midi: number; velocity?: number }[];
  duration: number;
  createdAt: number;
}

export interface DrumPattern {
  id?: number;
  name: string;
  bpm: number;
  steps: number;
  swing: number;
  /** voice id → array of step velocities (0 = off) */
  grid: Record<string, number[]>;
  /** per-step timing offset as a fraction of a step (-0.5..0.5); absent = quantized */
  offsets?: Record<string, number[]>;
  createdAt: number;
}

export interface SavedChord {
  symbol: string;
  createdAt: number;
}

export interface SavedProgression {
  id?: number;
  name: string;
  key: string;
  mode: 'major' | 'minor';
  bpm: number;
  chords: string[];
  romans: string[];
  /** beats per chord (supports half-bar chords); absent = one bar each */
  beats?: number[];
  genre: string;
  createdAt: number;
}

export interface PracticeItem {
  id?: number;
  type: 'chord' | 'scale' | 'progression' | 'lesson' | 'track';
  ref: string;
  label: string;
  done: boolean;
  createdAt: number;
}

export interface EarTrainingResult {
  id?: number;
  mode: string;
  difficulty: string;
  correct: number;
  total: number;
  bestStreak: number;
  day: string;
  createdAt: number;
}

export interface RhythmResult {
  id?: number;
  exerciseId: string;
  bpm: number;
  /** fraction of hits within the tolerance window */
  accuracy: number;
  /** mean signed offset in ms (negative = early) */
  meanOffsetMs: number;
  hits: number;
  misses: number;
  day: string;
  createdAt: number;
}

export interface TrackFavorite {
  trackId: string;
  createdAt: number;
}

export interface TrackPlay {
  id?: number;
  trackId: string;
  playedAt: number;
}

export interface Playlist {
  id?: number;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
}

export interface KV {
  key: string;
  value: unknown;
}

export const DB_SCHEMA_VERSION = 2;

export class MusoraDB extends Dexie {
  kv!: EntityTable<KV, 'key'>;
  practiceSessions!: EntityTable<PracticeSession, 'id'>;
  lessonProgress!: EntityTable<LessonProgress, 'lessonId'>;
  courseState!: EntityTable<CourseState, 'courseId'>;
  recordings!: EntityTable<SavedRecording, 'id'>;
  drumPatterns!: EntityTable<DrumPattern, 'id'>;
  savedChords!: EntityTable<SavedChord, 'symbol'>;
  savedProgressions!: EntityTable<SavedProgression, 'id'>;
  practiceItems!: EntityTable<PracticeItem, 'id'>;
  earTraining!: EntityTable<EarTrainingResult, 'id'>;
  rhythmResults!: EntityTable<RhythmResult, 'id'>;
  trackFavorites!: EntityTable<TrackFavorite, 'trackId'>;
  trackHistory!: EntityTable<TrackPlay, 'id'>;
  playlists!: EntityTable<Playlist, 'id'>;
  achievements!: EntityTable<UnlockedAchievement, 'id'>;
  questionStats!: EntityTable<QuestionStat, 'key'>;

  constructor() {
    super('musora');
    this.version(1).stores({
      kv: '&key',
      practiceSessions: '++id, startedAt, day, activity',
      lessonProgress: '&lessonId, courseId, status, updatedAt',
      courseState: '&courseId, updatedAt',
      recordings: '++id, instrument, createdAt',
      drumPatterns: '++id, name, createdAt',
      savedChords: '&symbol, createdAt',
      savedProgressions: '++id, createdAt',
      practiceItems: '++id, type, ref, createdAt',
      earTraining: '++id, mode, day, createdAt',
      rhythmResults: '++id, exerciseId, day, createdAt',
      trackFavorites: '&trackId, createdAt',
      trackHistory: '++id, trackId, playedAt',
      playlists: '++id, name, createdAt',
      achievements: '&id, unlockedAt',
    });
    this.version(DB_SCHEMA_VERSION).stores({ questionStats: '&key, due' });
  }
}

export const db = new MusoraDB();

export function localDay(ts = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* ---------------- export / import ---------------- */

export interface ExportBundle {
  app: 'musora';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

export async function exportAllData(): Promise<ExportBundle> {
  const tables: Record<string, unknown[]> = {};
  for (const t of db.tables) tables[t.name] = await t.toArray();
  return { app: 'musora', schemaVersion: DB_SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

export async function importAllData(bundle: unknown, mode: 'replace' | 'merge' = 'replace'): Promise<void> {
  const b = bundle as ExportBundle;
  if (!b || b.app !== 'musora' || typeof b.tables !== 'object') throw new Error(tr('This file is not a MUSORA export.'));
  if (b.schemaVersion > DB_SCHEMA_VERSION) throw new Error(tr('This export comes from a newer version of MUSORA.'));
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      const rows = b.tables[t.name];
      if (!Array.isArray(rows)) continue;
      if (mode === 'replace') await t.clear();
      await t.bulkPut(rows);
    }
  });
}

export async function resetAllData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}
