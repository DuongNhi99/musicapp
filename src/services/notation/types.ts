/**
 * Playback score model. Built from MusicXML or MIDI *independently* of any
 * notation renderer. All musical positions are in quarter-note beats from the
 * start of the score (beat 0 = first downbeat of measure 0, pickup included).
 */

export interface TabPosition {
  /** MusicXML string number: 1 = highest-pitched string */
  string: number;
  fret: number;
}

export interface PlaybackNote {
  /** start position in quarter-note beats */
  startBeat: number;
  /** sounding length in quarter-note beats (ties already merged) */
  durationBeats: number;
  /** sounding MIDI pitch (C4 = 60), transposition elements already applied */
  midi: number;
  /** 0..1 */
  velocity: number;
  /** index into `PlaybackScore.parts` */
  part: number;
  /** 1-based staff number within the part */
  staff: number;
  voice: string;
  measureIndex: number;
  /** present when the source carried <technical><string>/<fret> */
  tab?: TabPosition;
}

export interface MeasureInfo {
  index: number;
  /** printed measure number (MusicXML `number` attribute or 1-based index) */
  number: string;
  startBeat: number;
  /** actual length in quarter beats (pickups may be shorter than the time signature) */
  lengthBeats: number;
  timeSig: [number, number];
  /** key signature as number of fifths (-7..7) */
  fifths: number;
  /** written (engraved) measure index when repeats were unrolled; absent = same as `index` */
  writtenIndex?: number;
  /** start beat of the written measure; absent = same as `startBeat` */
  writtenStartBeat?: number;
  /** 1-based pass through a repeated section (absent/1 = first time) */
  pass?: number;
}

export interface TempoEvent {
  beat: number;
  /** quarter notes per minute */
  bpm: number;
}

export interface StaffInfo {
  /** 1-based */
  number: number;
  clef: string;
  isTab: boolean;
  /** open-string MIDI notes, lowest string first (TAB staves only) */
  tuning?: number[];
}

export interface PartInfo {
  id: string;
  name: string;
  staves: StaffInfo[];
  /** two staves with G + F clefs → grand staff piano-style part */
  isGrandStaff: boolean;
  /** MIDI program (0-based) when known */
  program?: number;
}

export interface ChordSymbol {
  beat: number;
  measureIndex: number;
  /** display text, e.g. "Cmaj7", "G/B" */
  text: string;
}

export type ScoreSource = 'musicxml' | 'midi';

export interface PlaybackScore {
  title: string;
  composer?: string;
  source: ScoreSource;
  parts: PartInfo[];
  /** sorted by startBeat, then midi */
  notes: PlaybackNote[];
  measures: MeasureInfo[];
  /** sorted by beat; always has an entry at beat 0 */
  tempos: TempoEvent[];
  chords: ChordSymbol[];
  /** end of the last measure in beats */
  totalBeats: number;
  /** true when at least one note has string/fret info */
  hasTab: boolean;
  /** non-fatal notes about what was approximated or skipped while importing */
  warnings: string[];
}

/** A selectable audio "track" = one staff of one part. */
export interface TrackRef {
  part: number;
  staff: number;
}

export const trackKey = (t: TrackRef) => `${t.part}:${t.staff}`;
