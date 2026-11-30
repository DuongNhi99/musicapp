import type { InstrumentPresetId } from '@/services/audio/instruments/presets';
import type { DrumVoiceId } from '@/services/audio/instruments/DrumKit';

/**
 * Course content model for the Academy. All lesson content is data: the lesson
 * page renders blocks generically, so adding a course never needs new UI code.
 */

export type CourseInstrument = 'guitar' | 'piano' | 'theory' | 'ukulele' | 'bass' | 'drums';
export type CourseLevel = 'Beginner' | 'Basic' | 'Intermediate' | 'Advanced' | 'Expert';

export const COURSE_LEVELS: CourseLevel[] = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'];
export const COURSE_INSTRUMENTS: CourseInstrument[] = ['guitar', 'piano', 'theory', 'ukulele', 'bass', 'drums'];

/**
 * Learning modes a lesson can offer (shown as tabs).
 * - watch: reading, diagrams, audio examples, video placeholders
 * - listen-repeat: the app plays a phrase, you play it back
 * - practice: hands-on drills (play the chord, play along with audio)
 * - follow-notes: the next target note is highlighted; advance by playing it
 * - challenge: the same exercises without hints, timed
 * - assessment: the lesson quiz (score saved)
 */
export type LearningMode = 'watch' | 'listen-repeat' | 'practice' | 'follow-notes' | 'challenge' | 'assessment';

export const LEARNING_MODES: LearningMode[] = ['watch', 'listen-repeat', 'practice', 'follow-notes', 'challenge', 'assessment'];

/** Instrument surface an exercise is played on. */
export type ExerciseSurface = 'piano' | 'guitar' | 'ukulele' | 'bass';

/* ---------------- blocks ---------------- */

export interface TextBlock {
  type: 'text';
  title?: string;
  /** paragraphs; supports **bold** and `code` inline */
  paragraphs: string[];
}

export interface ListBlock {
  type: 'list';
  title?: string;
  ordered?: boolean;
  items: string[];
}

export interface CalloutBlock {
  type: 'callout';
  tone: 'tip' | 'info' | 'warning';
  title?: string;
  text: string;
  link?: { to: string; label: string };
}

export interface ChordDiagramBlock {
  type: 'chord-diagram';
  instrument: 'guitar' | 'ukulele';
  /** chord symbols, e.g. ["Em", "Am"] — voicings come from generateVoicings */
  chords: string[];
  caption?: string;
  /** let the reader strum each chord */
  playable?: boolean;
}

export interface PianoDiagramBlock {
  type: 'piano-diagram';
  title?: string;
  /** inclusive MIDI range (should start/end on white keys) */
  range: [number, number];
  /** highlighted keys */
  highlight: number[];
  /** secondary highlight (e.g. black-key groups) */
  secondary?: number[];
  labels?: 'none' | 'c' | 'all';
  caption?: string;
  /** play the highlighted notes together (chord) or in order (melody) */
  play?: 'chord' | 'melody';
}

export interface FretMarkSpec {
  /** 0 = lowest-pitched string */
  string: number;
  fret: number;
  label?: string;
  tone?: 'amber' | 'blue' | 'green' | 'muted' | 'root';
}

export interface FretboardDiagramBlock {
  type: 'fretboard-diagram';
  title?: string;
  instrument: 'guitar' | 'ukulele' | 'bass';
  frets: number;
  marks: FretMarkSpec[];
  noteLabels?: 'none' | 'marked' | 'all';
  caption?: string;
}

export interface TabNote {
  /** 0 = lowest-pitched string */
  string: number;
  fret: number;
  /** start position in beats */
  beat: number;
  /** length in beats */
  beats: number;
}

export interface TabBlock {
  type: 'tab';
  title?: string;
  instrument: 'guitar' | 'ukulele' | 'bass';
  notes: TabNote[];
  bpm: number;
  caption?: string;
}

export interface StaffBlock {
  type: 'staff';
  title?: string;
  /** natural notes on a treble staff, e.g. ["E4", "G4"] */
  notes: string[];
  showNames?: boolean;
  caption?: string;
  playable?: boolean;
}

export interface AudioEvent {
  /** start in beats from the beginning */
  beat: number;
  /** length in beats */
  beats: number;
  midi: number[];
  velocity?: number;
  /** strum the notes (guitar) instead of striking them together */
  strum?: 'down' | 'up';
  /** shown while this event sounds */
  label?: string;
}

export interface AudioExampleBlock {
  type: 'audio';
  title: string;
  description?: string;
  preset: InstrumentPresetId;
  bpm: number;
  events: AudioEvent[];
  /** total length in beats (defaults to the end of the last event) */
  lengthBeats?: number;
  metronome?: boolean;
  /** count-in beats with clicks before the example starts */
  countIn?: number;
  loop?: boolean;
  /** optional visual step pattern (e.g. strumming D - D U), highlighted in time */
  pattern?: { labels: string[]; stepBeats: number };
  /** shown in the Practice tab instead of Watch & Learn */
  mode?: LearningMode;
}

export interface VideoPlaceholderBlock {
  type: 'video';
  title: string;
  /** what the video would cover */
  description: string;
  minutes?: number;
}

export interface ListenRepeatBlock {
  type: 'listen-repeat';
  title: string;
  instructions?: string;
  surface: ExerciseSurface;
  preset: InstrumentPresetId;
  /** MIDI phrase the user must play back, in order */
  phrase: number[];
  bpm: number;
  /** piano range or number of frets shown */
  range?: [number, number];
  frets?: number;
}

export interface FollowTarget {
  midi: number;
  /** preferred fretted position for highlighting (guitar/ukulele) */
  string?: number;
  fret?: number;
  /** e.g. finger number or lyric syllable */
  label?: string;
}

export interface FollowNotesBlock {
  type: 'follow-notes';
  title: string;
  instructions?: string;
  surface: ExerciseSurface;
  preset: InstrumentPresetId;
  targets: FollowTarget[];
  range?: [number, number];
  frets?: number;
}

export interface PlayChordBlock {
  type: 'play-chord';
  title: string;
  instructions?: string;
  surface: ExerciseSurface;
  preset: InstrumentPresetId;
  chord: string;
  range?: [number, number];
  frets?: number;
}

/** A looping drum pattern played on the synthesized kit (step grid). */
export interface DrumGrooveBlock {
  type: 'drum-groove';
  title: string;
  description?: string;
  bpm: number;
  steps: 8 | 16;
  /** per voice: 'X' accent, 'x' normal hit, '.' rest — one character per step */
  rows: Partial<Record<DrumVoiceId, string>>;
  swing?: number;
  mode?: LearningMode;
}

/** Tap a rhythm in time; scored against the audio clock (latency-compensated). */
export interface RhythmTapBlock {
  type: 'rhythm-tap';
  title: string;
  instructions?: string;
  bpm: number;
  /** onsets within one 4/4 bar, in beats (0 ≤ x < 4) */
  onsets: number[];
  /** bars to play after the 1-bar count-in (default 2) */
  bars?: number;
  /** hit window in ms (default 100) */
  windowMs?: number;
  /** drum sound for the demo and tap feedback (default snare) */
  voice?: DrumVoiceId;
}

export interface QuizQuestion {
  prompt: string;
  options: string[];
  /** index into options */
  answer: number;
  explanation: string;
  /** optional notes rendered on a treble staff with the question */
  staff?: string[];
  /** optional MIDI notes the learner can listen to */
  listen?: number[];
}

export interface QuizBlock {
  type: 'quiz';
  title?: string;
  questions: QuizQuestion[];
  /** fraction needed to pass (default 0.7) */
  passMark?: number;
}

export type LessonBlock =
  | TextBlock
  | ListBlock
  | CalloutBlock
  | ChordDiagramBlock
  | PianoDiagramBlock
  | FretboardDiagramBlock
  | TabBlock
  | StaffBlock
  | AudioExampleBlock
  | VideoPlaceholderBlock
  | ListenRepeatBlock
  | FollowNotesBlock
  | PlayChordBlock
  | DrumGrooveBlock
  | RhythmTapBlock
  | QuizBlock;

export type LessonBlockType = LessonBlock['type'];

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  modes: LearningMode[];
  blocks: LessonBlock[];
}

export interface Course {
  id: string;
  title: string;
  instrument: CourseInstrument;
  level: CourseLevel;
  summary: string;
  description: string;
  estimatedMinutes: number;
  prerequisites: string[];
  tags: string[];
  lessons: Lesson[];
  sample: boolean;
}

/* ---------------- mode helpers ---------------- */

const EXERCISE_TYPES: LessonBlockType[] = ['listen-repeat', 'follow-notes', 'play-chord', 'rhythm-tap'];

export function isExerciseBlock(b: LessonBlock): b is ListenRepeatBlock | FollowNotesBlock | PlayChordBlock | RhythmTapBlock {
  return EXERCISE_TYPES.includes(b.type);
}

/** Primary tab a block appears in. Exercise blocks additionally appear in Challenge. */
export function blockMode(b: LessonBlock): LearningMode {
  switch (b.type) {
    case 'quiz':
      return 'assessment';
    case 'listen-repeat':
      return 'listen-repeat';
    case 'follow-notes':
      return 'follow-notes';
    case 'play-chord':
    case 'rhythm-tap':
      return 'practice';
    case 'drum-groove':
      return b.mode ?? 'watch';
    case 'audio':
      return b.mode ?? 'watch';
    default:
      return 'watch';
  }
}

export function blocksForMode(lesson: Lesson, mode: LearningMode): LessonBlock[] {
  if (mode === 'challenge') return lesson.blocks.filter(isExerciseBlock);
  return lesson.blocks.filter((b) => blockMode(b) === mode);
}

/** Derive the available modes from a lesson's blocks (keeps data consistent). */
export function deriveModes(blocks: LessonBlock[]): LearningMode[] {
  const set = new Set<LearningMode>(blocks.map(blockMode));
  if (blocks.some(isExerciseBlock)) set.add('challenge');
  return LEARNING_MODES.filter((m) => set.has(m));
}

/** Authoring helper: fills `modes` from the blocks. */
export function lesson(l: Omit<Lesson, 'modes'>): Lesson {
  return { ...l, modes: deriveModes(l.blocks) };
}

/** Authoring helper: fills `estimatedMinutes` from the lessons. */
export function course(c: Omit<Course, 'estimatedMinutes'>): Course {
  return { ...c, estimatedMinutes: c.lessons.reduce((a, l) => a + l.minutes, 0) };
}
