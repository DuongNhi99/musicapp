import { course, lesson, type Course } from './types';
import { melodyEvents } from './shapes';

/*
 * Rhythm-section starter courses — original sample content written for MUSORA.
 * Bass standard tuning E1 A1 D2 G2 = MIDI 28 33 38 43 (string 0 = low E).
 */

const B = 'bass-guitar' as const;

export const bassBasics: Course = course({
  id: 'bass-basics',
  title: 'Bass Basics',
  instrument: 'bass',
  level: 'Beginner',
  summary: 'Tune up, find root notes, lock in with eighth notes and play your first root–fifth grooves.',
  description:
    'A four-lesson introduction to the electric bass. You will learn the four strings, the first-position notes, how to play steady root notes under a chord progression and the root–fifth shape that powers countless bass lines. Every exercise listens to what you play on the on-screen fretboard.',
  prerequisites: ['A 4-string bass — or the on-screen fretboard'],
  tags: ['short course', 'groove', 'root notes'],
  sample: true,
  lessons: [
    lesson({
      id: 'bass-strings-tuning',
      title: 'Meet the bass & tune up',
      summary: 'Four strings, E A D G — an octave below the lowest four guitar strings.',
      minutes: 8,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A standard bass has four strings tuned **E A D G**, from the thickest (closest to your chin) to the thinnest. They are the same note names as the lowest four guitar strings, but **one octave lower**.',
            'The bass connects harmony and rhythm: it usually plays the **root** of each chord and locks in with the kick drum. Clear, steady notes matter more than speed.',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'Open strings',
          instrument: 'bass',
          frets: 5,
          marks: [
            { string: 0, fret: 0, label: 'E', tone: 'amber' },
            { string: 1, fret: 0, label: 'A', tone: 'amber' },
            { string: 2, fret: 0, label: 'D', tone: 'amber' },
            { string: 3, fret: 0, label: 'G', tone: 'amber' },
          ],
          noteLabels: 'marked',
          caption: 'Tap a string to hear it. The low E is about 41 Hz.',
        },
        { type: 'callout', tone: 'tip', title: 'Tune first', text: 'Open the tuner, choose Bass mode and pluck one string at a time.', link: { to: '/tuner', label: 'Open the tuner' } },
        { type: 'video', title: 'Holding the bass and plucking with two fingers', description: 'Posture, thumb anchor on the pickup and alternating index/middle fingers.', minutes: 4 },
        {
          type: 'follow-notes',
          title: 'Play every open string',
          instructions: 'Pluck each highlighted open string, from low E to G.',
          surface: 'bass',
          preset: B,
          frets: 5,
          targets: [
            { midi: 28, string: 0, fret: 0, label: 'E' },
            { midi: 33, string: 1, fret: 0, label: 'A' },
            { midi: 38, string: 2, fret: 0, label: 'D' },
            { midi: 43, string: 3, fret: 0, label: 'G' },
          ],
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'What are the open strings of a standard 4-string bass, low to high?', options: ['E A D G', 'G C E A', 'E A D G B E', 'D A D G'], answer: 0, explanation: 'E A D G — the same names as the lowest four guitar strings, an octave lower.' },
            { prompt: 'Compared with a guitar’s low E string, the bass low E sounds…', options: ['the same', 'one octave lower', 'one octave higher', 'a fifth lower'], answer: 1, explanation: 'The bass is written like guitar but sounds an octave lower.' },
            { prompt: 'What does the bass most often play under a chord?', options: ['The 7th', 'The root', 'The melody', 'Random notes'], answer: 1, explanation: 'Playing the root anchors the harmony for the whole band.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'bass-first-position',
      title: 'First-position notes',
      summary: 'One finger per fret: the notes on the E and A strings.',
      minutes: 10,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Place your fretting hand so each finger covers one fret: index on fret 1, middle on 2, ring on 3, pinky on 4. This **one-finger-per-fret** position lets you reach every note in the first five frets without moving.',
            'On the **E string**: open E, fret 1 F, fret 3 G, fret 5 A. On the **A string**: open A, fret 2 B, fret 3 C, fret 5 D.',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'Natural notes on the E and A strings',
          instrument: 'bass',
          frets: 5,
          marks: [
            { string: 0, fret: 0, label: 'E' },
            { string: 0, fret: 1, label: 'F' },
            { string: 0, fret: 3, label: 'G' },
            { string: 0, fret: 5, label: 'A' },
            { string: 1, fret: 0, label: 'A' },
            { string: 1, fret: 2, label: 'B' },
            { string: 1, fret: 3, label: 'C', tone: 'root' },
            { string: 1, fret: 5, label: 'D' },
          ],
          noteLabels: 'marked',
        },
        {
          type: 'follow-notes',
          title: 'Walk up the E string',
          surface: 'bass',
          preset: B,
          frets: 5,
          targets: [
            { midi: 28, string: 0, fret: 0, label: 'E' },
            { midi: 29, string: 0, fret: 1, label: 'F' },
            { midi: 31, string: 0, fret: 3, label: 'G' },
            { midi: 33, string: 0, fret: 5, label: 'A' },
          ],
        },
        {
          type: 'follow-notes',
          title: 'Walk up the A string',
          surface: 'bass',
          preset: B,
          frets: 5,
          targets: [
            { midi: 33, string: 1, fret: 0, label: 'A' },
            { midi: 35, string: 1, fret: 2, label: 'B' },
            { midi: 36, string: 1, fret: 3, label: 'C' },
            { midi: 38, string: 1, fret: 5, label: 'D' },
          ],
        },
        { type: 'listen-repeat', title: 'Echo: E – G – A', instructions: 'Listen, then play the three notes back on the E string.', surface: 'bass', preset: B, phrase: [28, 31, 33], bpm: 80, frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which note is at fret 3 of the A string?', options: ['B', 'C', 'D', 'C♯'], answer: 1, explanation: 'A → A♯ (1) → B (2) → C (3).' },
            { prompt: 'Fret 5 on the E string sounds the same as…', options: ['the open A string', 'the open D string', 'fret 3 on the A string', 'the open G string'], answer: 0, explanation: 'That is how you tune by ear: E-string fret 5 = open A.' },
            { prompt: 'In one-finger-per-fret position, which finger plays fret 3?', options: ['Index', 'Middle', 'Ring', 'Pinky'], answer: 2, explanation: 'Index 1, middle 2, ring 3, pinky 4.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'bass-eighth-roots',
      title: 'Locking in: eighth-note roots',
      summary: 'Steady eighth notes on the roots of C – G – Am – F.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Most pop and rock bass parts start here: play the **root** of each chord as steady **eighth notes** — count “1 & 2 & 3 & 4 &”.',
            'Progression: **C – G – Am – F**, one bar each. Roots: C (A string, fret 3), G (E string, fret 3), A (open A), F (E string, fret 1).',
          ],
        },
        {
          type: 'tab',
          title: 'Root line (first beat of each bar shown)',
          instrument: 'bass',
          bpm: 84,
          notes: [
            { string: 1, fret: 3, beat: 0, beats: 4 },
            { string: 0, fret: 3, beat: 4, beats: 4 },
            { string: 1, fret: 0, beat: 8, beats: 4 },
            { string: 0, fret: 1, beat: 12, beats: 4 },
          ],
          caption: 'Each note is repeated as eight eighth notes in the full groove.',
        },
        {
          type: 'audio',
          title: 'The full groove with click',
          description: 'Eight eighth notes per chord. Keep your plucking fingers alternating.',
          preset: B,
          bpm: 84,
          metronome: true,
          countIn: 4,
          loop: true,
          events: melodyEvents([
            ...Array.from({ length: 8 }, () => ['C2', 0.5] as [string, number]),
            ...Array.from({ length: 8 }, () => ['G1', 0.5] as [string, number]),
            ...Array.from({ length: 8 }, () => ['A1', 0.5] as [string, number]),
            ...Array.from({ length: 8 }, () => ['F1', 0.5] as [string, number]),
          ]),
        },
        {
          type: 'follow-notes',
          title: 'Find the four roots',
          surface: 'bass',
          preset: B,
          frets: 5,
          targets: [
            { midi: 36, string: 1, fret: 3, label: 'C' },
            { midi: 31, string: 0, fret: 3, label: 'G' },
            { midi: 33, string: 1, fret: 0, label: 'A' },
            { midi: 29, string: 0, fret: 1, label: 'F' },
          ],
        },
        { type: 'callout', tone: 'info', title: 'Play along', text: 'Loop a pop backing track in the Jam Studio and play roots along with it.', link: { to: '/backing-tracks', label: 'Open backing tracks' } },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many eighth notes are in one bar of 4/4?', options: ['4', '6', '8', '16'], answer: 2, explanation: 'Two per beat × four beats.' },
            { prompt: 'Where is the root of the G chord in this lesson?', options: ['Open G string', 'E string, fret 3', 'A string, fret 3', 'D string, fret 5'], answer: 1, explanation: 'The low G on the E string, fret 3, keeps the line in the bass register.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'bass-root-fifth',
      title: 'Root–fifth grooves',
      summary: 'The movable shape every bassist uses: one string up, two frets over.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'The **fifth** of a chord is always in the same place relative to the root: **one string higher, two frets further up**. That makes the root–fifth pattern a movable shape that works for every major and minor chord.',
            'Example: root C (A string, fret 3) → fifth G (D string, fret 5).',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'Root–fifth shape on C',
          instrument: 'bass',
          frets: 7,
          marks: [
            { string: 1, fret: 3, label: 'R', tone: 'root' },
            { string: 2, fret: 5, label: '5', tone: 'blue' },
          ],
          noteLabels: 'marked',
        },
        {
          type: 'tab',
          title: 'Root–fifth on C and G',
          instrument: 'bass',
          bpm: 80,
          notes: [
            { string: 1, fret: 3, beat: 0, beats: 2 },
            { string: 2, fret: 5, beat: 2, beats: 2 },
            { string: 0, fret: 3, beat: 4, beats: 2 },
            { string: 1, fret: 5, beat: 6, beats: 2 },
          ],
        },
        { type: 'listen-repeat', title: 'Echo the root–fifth figure', instructions: 'C – G – C, then G – D – G.', surface: 'bass', preset: B, phrase: [36, 43, 36, 31, 38, 31], bpm: 84, frets: 7 },
        {
          type: 'follow-notes',
          title: 'Root–fifth through the progression',
          instructions: 'C → G, G → D, A → E, F → C.',
          surface: 'bass',
          preset: B,
          frets: 7,
          targets: [
            { midi: 36, string: 1, fret: 3, label: 'R' },
            { midi: 43, string: 2, fret: 5, label: '5' },
            { midi: 31, string: 0, fret: 3, label: 'R' },
            { midi: 38, string: 1, fret: 5, label: '5' },
            { midi: 33, string: 1, fret: 0, label: 'R' },
            { midi: 40, string: 2, fret: 2, label: '5' },
            { midi: 29, string: 0, fret: 1, label: 'R' },
            { midi: 36, string: 1, fret: 3, label: '5' },
          ],
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'From a root on the E string, where is its fifth?', options: ['Same string, 5 frets up', 'A string, 2 frets up', 'A string, same fret', 'D string, 2 frets up'], answer: 1, explanation: 'One string higher, two frets further: a perfect fifth (7 semitones).' },
            { prompt: 'What is the fifth of A?', options: ['D', 'E', 'C♯', 'F'], answer: 1, explanation: 'A B C♯ D **E** — the fifth note of the A major scale.' },
            { prompt: 'Does the root–fifth shape work for minor chords too?', options: ['Yes — the fifth is the same', 'No — minor chords use a flat fifth'], answer: 0, explanation: 'Major and minor triads share the perfect fifth; only the third differs.' },
          ],
        },
      ],
    }),
  ],
});

export const drumBasics: Course = course({
  id: 'drum-basics',
  title: 'Drum Basics',
  instrument: 'drums',
  level: 'Beginner',
  summary: 'Count like a drummer, play the classic rock beat, master eighth-note hi-hats and your first fill.',
  description:
    'A four-lesson introduction to drumming on the MUSORA kit. Every groove plays on the drum kit so you can hear it, and every tapping exercise is timed against the audio clock — the same honest scoring as the Practice Lab rhythm trainer.',
  prerequisites: ['Nothing — tap on screen, use your keyboard, or practise on a real kit'],
  tags: ['short course', 'rhythm', 'grooves'],
  sample: true,
  lessons: [
    lesson({
      id: 'drums-kit-counting',
      title: 'Meet the kit & count the beat',
      summary: 'Kick, snare, hi-hat — and steady quarter notes.',
      minutes: 8,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A basic drum kit has a **kick (bass) drum** played with your foot, a **snare** in front of you, a **hi-hat** (two cymbals) on your left (for right-handed players), plus **toms** and **cymbals**.',
            'Music is counted in **beats**. In 4/4 time, count “**1 2 3 4**” evenly — each count is a **quarter note**.',
          ],
        },
        { type: 'callout', tone: 'tip', title: 'Try the pads', text: 'Every kit piece is on the Drum Pads page — use the on-screen pads or keys Q–V.', link: { to: '/studio/drums', label: 'Open drum pads' } },
        { type: 'drum-groove', title: 'Quarter notes on the hi-hat', description: 'Four even hits per bar. Count along out loud.', bpm: 80, steps: 16, rows: { hihat: 'X...x...x...x...', kick: 'X...............' } },
        { type: 'video', title: 'Grip and stick height', description: 'Matched grip, fulcrum between thumb and index finger, letting the stick rebound.', minutes: 4 },
        { type: 'rhythm-tap', title: 'Tap steady quarter notes', instructions: 'After the count-in, tap on every beat.', bpm: 72, onsets: [0, 1, 2, 3], windowMs: 110, voice: 'hihat' },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which drum is played with the foot?', options: ['Snare', 'Kick (bass) drum', 'Floor tom', 'Ride'], answer: 1, explanation: 'The kick pedal drives the bass drum.' },
            { prompt: 'How many quarter notes are in a bar of 4/4?', options: ['2', '3', '4', '8'], answer: 2, explanation: 'Four beats, one quarter note each.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'drums-rock-beat',
      title: 'Your first rock beat',
      summary: 'Kick on 1 and 3, snare on 2 and 4, eighth notes on the hats.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'The rock beat has three layers: **hi-hat** eighth notes (“1 & 2 & 3 & 4 &”), **kick** on beats **1 and 3**, and **snare** on beats **2 and 4** — the **backbeat**.',
            'Learn the layers one at a time: first the backbeat, then add the kick, then the hi-hat.',
          ],
        },
        { type: 'drum-groove', title: 'The basic rock beat', bpm: 90, steps: 16, rows: { hihat: 'x.x.x.x.x.x.x.x.', snare: '....X.......X...', kick: 'X.......X.......' } },
        { type: 'rhythm-tap', title: 'Backbeat: snare on 2 and 4', instructions: 'Tap only on beats 2 and 4 — the click plays every beat.', bpm: 80, onsets: [1, 3], windowMs: 100, voice: 'snare' },
        { type: 'rhythm-tap', title: 'Kick on 1 and 3', bpm: 80, onsets: [0, 2], windowMs: 100, voice: 'kick' },
        { type: 'drum-groove', title: 'Variation: extra kick on the “and” of 3', bpm: 90, steps: 16, rows: { hihat: 'x.x.x.x.x.x.x.x.', snare: '....X.......X...', kick: 'X.......X.X.....' } },
        { type: 'rhythm-tap', title: 'Kick variation: 1, 3 and “3-and”', bpm: 80, onsets: [0, 2, 2.5], windowMs: 90, voice: 'kick' },
        {
          type: 'quiz',
          questions: [
            { prompt: 'On which beats does the snare play in a basic rock beat?', options: ['1 and 3', '2 and 4', 'Every beat', 'Only beat 1'], answer: 1, explanation: 'The snare backbeat on 2 and 4 gives rock its drive.' },
            { prompt: 'How many hi-hat hits are in one bar of eighth notes?', options: ['4', '6', '8', '16'], answer: 2, explanation: 'Two per beat × four beats = 8.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'drums-eighths',
      title: 'Eighth notes & off-beats',
      summary: 'Even “1 & 2 &” subdivisions and playing between the beats.',
      minutes: 10,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            '**Eighth notes** split each beat into two equal halves: “**1** & **2** & **3** & **4** &”. Keep them perfectly even — no rushing the “&”.',
            'Playing **only** the “&”s (the **off-beats**) is a great independence exercise and the basis of many disco and reggae hi-hat parts.',
          ],
        },
        { type: 'drum-groove', title: 'Open hi-hat on the off-beats (disco)', bpm: 110, steps: 16, rows: { openhat: '..X...X...X...X.', hihat: 'x...x...x...x...', snare: '....X.......X...', kick: 'X...X...X...X...' } },
        { type: 'rhythm-tap', title: 'Even eighth notes', bpm: 76, onsets: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], windowMs: 80, voice: 'hihat' },
        { type: 'rhythm-tap', title: 'Only the off-beats', instructions: 'The click marks the beats — tap exactly halfway between them.', bpm: 76, onsets: [0.5, 1.5, 2.5, 3.5], windowMs: 80, voice: 'openhat' },
        { type: 'callout', tone: 'info', title: 'More rhythm drills', text: 'The Rhythm trainer (under Metronome) has more patterns (triplets, dotted rhythms, syncopation) and latency calibration.', link: { to: '/practice?tab=rhythm', label: 'Open the rhythm trainer' } },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How do you count eighth notes?', options: ['1 2 3 4', '1 & 2 & 3 & 4 &', '1 e & a', '1 trip let'], answer: 1, explanation: '“&” marks the second half of each beat.' },
            { prompt: 'An off-beat is…', options: ['beat 1', 'a missed note', 'the “&” between beats', 'a cymbal crash'], answer: 2, explanation: 'Off-beats fall halfway between the main beats.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'drums-first-fill',
      title: 'Your first fill & crash',
      summary: 'Sixteenth notes on the toms, then land on the crash.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A **fill** decorates the end of a phrase. The classic beginner fill replaces beat 4 of the last bar with four **sixteenth notes** (“4 e & a”) moving down the toms.',
            'Land the next downbeat with a **crash cymbal and kick together**. The most important part of a fill is getting back to beat 1 on time.',
          ],
        },
        { type: 'drum-groove', title: 'Beat + fill on beat 4', bpm: 84, steps: 16, rows: { crash: 'X...............', hihat: '..x.x.x.x.x.....', snare: '....X.......XX..', 'tom-high': '..............X.', 'tom-low': '...............X', kick: 'X.......X.......' } },
        { type: 'rhythm-tap', title: 'Sixteenths on beat 4', instructions: 'Tap “4 e & a”, then the crash on the next “1”.', bpm: 70, onsets: [0, 3, 3.25, 3.5, 3.75], windowMs: 70, voice: 'tom-mid' },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many sixteenth notes fit in one beat?', options: ['2', '3', '4', '8'], answer: 2, explanation: 'Counted “1 e & a”.' },
            { prompt: 'What usually lands on the downbeat after a fill?', options: ['Silence', 'Crash + kick', 'Only the hi-hat', 'A tom'], answer: 1, explanation: 'Crash and kick together mark the start of the new section.' },
          ],
        },
      ],
    }),
  ],
});
