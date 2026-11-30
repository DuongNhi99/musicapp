import { course, lesson, type Course } from './types';
import { chordEvents, melodyEvents, notes, strumEvents } from './shapes';

/*
 * Two shorter starter courses — original sample content written for MUSORA.
 * Ukulele standard (re-entrant) tuning: G4 C4 E4 A4 = MIDI 67 60 64 69.
 */

const U = 'ukulele' as const;
const P = 'grand-piano' as const;

export const ukuleleStarter: Course = course({
  id: 'ukulele-starter',
  title: 'Ukulele Starter',
  instrument: 'ukulele',
  level: 'Beginner',
  summary: 'A short course: tune up, learn C, Am, F and G, and strum a four-chord loop.',
  description:
    'A compact three-lesson introduction to the ukulele. Learn the unusual re-entrant tuning, four chords that unlock hundreds of songs, and a classic island strum played against a metronome.',
  prerequisites: ['A soprano, concert or tenor ukulele — or the on-screen fretboard'],
  tags: ['short course', 'chords', 'strumming'],
  sample: true,
  lessons: [
    lesson({
      id: 'uke-tuning',
      title: 'Meet the ukulele & tune up',
      summary: 'G C E A — and why the G string is higher than you expect.',
      minutes: 8,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'The ukulele has four strings tuned **G C E A** (from the string nearest your chin to the one nearest the floor). The G string is tuned **higher** than the C string — this is called **re-entrant tuning**, and it gives the ukulele its bright, sparkling sound.',
            'A well-known way to remember the sound is the phrase “My Dog Has Fleas” sung to the four open strings.',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'Open strings',
          instrument: 'ukulele',
          frets: 5,
          marks: [
            { string: 0, fret: 0, label: 'G', tone: 'amber' },
            { string: 1, fret: 0, label: 'C', tone: 'root' },
            { string: 2, fret: 0, label: 'E', tone: 'amber' },
            { string: 3, fret: 0, label: 'A', tone: 'amber' },
          ],
          caption: 'Drawn like tab: the A string (1st) is on top.',
        },
        { type: 'audio', title: 'Open strings: G C E A', preset: U, bpm: 72, events: melodyEvents([['G4', 1], ['C4', 1], ['E4', 1], ['A4', 2]]) },
        { type: 'callout', tone: 'tip', title: 'Use the tuner', text: 'The MUSORA tuner hears your ukulele through the microphone. Choose a ukulele tuning there for string-by-string guidance.', link: { to: '/tuner', label: 'Open the tuner' } },
        { type: 'listen-repeat', title: 'Echo the open strings', surface: 'ukulele', preset: U, phrase: notes('G4 C4 E4 A4'), bpm: 72, frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Standard ukulele tuning is…', options: ['G C E A', 'E A D G', 'A D F♯ B', 'D G B E'], answer: 0, explanation: 'G C E A, with a high G (re-entrant).' },
            { prompt: 'Which string is the lowest in pitch on a standard ukulele?', options: ['G', 'C', 'E', 'A'], answer: 1, explanation: 'Because the G is tuned high, the C string is the lowest note.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'uke-four-chords',
      title: 'Four chords: C, Am, F, G',
      summary: 'The chord set behind hundreds of songs.',
      minutes: 12,
      blocks: [
        { type: 'chord-diagram', instrument: 'ukulele', chords: ['C', 'Am', 'F', 'G'], playable: true, caption: 'Tap a diagram to hear it.' },
        {
          type: 'text',
          paragraphs: [
            '**C** needs just one finger. **Am** is also one finger, and **F** is Am plus finger 1 on the E string — so Am → F is a one-finger change. **G** is a small triangle shape on the C, E and A strings.',
          ],
        },
        { type: 'audio', title: 'C – Am – F – G', preset: U, bpm: 76, metronome: true, countIn: 4, events: strumEvents([{ symbol: 'C', bars: 1 }, { symbol: 'Am', bars: 1 }, { symbol: 'F', bars: 1 }, { symbol: 'G', bars: 1 }], 'D D D D', 1, 'ukulele') },
        { type: 'play-chord', title: 'Play C', surface: 'ukulele', preset: U, chord: 'C', frets: 5 },
        { type: 'play-chord', title: 'Play F', surface: 'ukulele', preset: U, chord: 'F', frets: 5 },
        { type: 'play-chord', title: 'Play G', surface: 'ukulele', preset: U, chord: 'G', frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many fingers does the C chord need on ukulele?', options: ['1', '2', '3', '4'], answer: 0, explanation: 'Just finger 3 on the 3rd fret of the A string.' },
            { prompt: 'F is Am plus…', options: ['A finger on the E string, 1st fret', 'A finger on the A string, 3rd fret', 'A barre', 'Nothing'], answer: 0, explanation: 'Am = 2000, F = 2010.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'uke-island-strum',
      title: 'The island strum',
      summary: 'D – D U – U D U over a four-chord loop.',
      minutes: 10,
      blocks: [
        { type: 'text', paragraphs: ['The “island strum” is the same as the guitar folk strum: **D – D U – U D U**. Keep the hand moving down and up in eighth notes and only touch the strings where the pattern says.'] },
        {
          type: 'audio',
          title: 'Play along: C – G – Am – F',
          preset: U,
          bpm: 80,
          metronome: true,
          countIn: 4,
          loop: true,
          mode: 'practice',
          events: strumEvents([{ symbol: 'C', bars: 1 }, { symbol: 'G', bars: 1 }, { symbol: 'Am', bars: 1 }, { symbol: 'F', bars: 1 }], 'D-DU-UDU', 0.5, 'ukulele'),
          pattern: { labels: ['D', '–', 'D', 'U', '–', 'U', 'D', 'U'], stepBeats: 0.5 },
        },
        { type: 'play-chord', title: 'Play Am', surface: 'ukulele', preset: U, chord: 'Am', frets: 5 },
        {
          type: 'quiz',
          questions: [{ prompt: 'Which beat has no strum in D – D U – U D U?', options: ['1', '2', '3', '4'], answer: 2, explanation: 'Beat 3 is a “–”: the hand moves but misses the strings.' }],
        },
      ],
    }),
  ],
});

export const theoryBasics: Course = course({
  id: 'theory-basics',
  title: 'Music Theory Basics',
  instrument: 'theory',
  level: 'Basic',
  summary: 'A short course: half steps, the major scale and how triads are built.',
  description:
    'Four short lessons that explain the “why” behind what you play: pitch and octaves, half and whole steps, the major-scale formula and building major and minor triads. Every idea is heard and played on the on-screen piano.',
  prerequisites: ['piano-beginner'],
  tags: ['short course', 'scales', 'intervals', 'triads'],
  sample: true,
  lessons: [
    lesson({
      id: 'pitch-and-octaves',
      title: 'Pitch & octaves',
      summary: 'High, low and the special sameness of the octave.',
      minutes: 6,
      blocks: [
        { type: 'text', paragraphs: ['**Pitch** is how high or low a sound is. When a note’s frequency doubles, we hear the “same” note one **octave** higher — so both share a letter name. A4 vibrates 440 times per second; A5 vibrates 880 times.'] },
        { type: 'audio', title: 'A3, A4, A5', preset: P, bpm: 70, events: melodyEvents([['A3', 1], ['A4', 1], ['A5', 2]]) },
        { type: 'listen-repeat', title: 'Echo: octave jump', surface: 'piano', preset: P, phrase: notes('C4 C5'), bpm: 72, range: [48, 84] },
        {
          type: 'quiz',
          questions: [{ prompt: 'A4 is 440 Hz. What is A5?', options: ['220 Hz', '660 Hz', '880 Hz', '450 Hz'], answer: 2, explanation: 'One octave up doubles the frequency.' }],
        },
      ],
    }),
    lesson({
      id: 'half-and-whole-steps',
      title: 'Half steps & whole steps',
      summary: 'The two building blocks of every scale.',
      minutes: 8,
      blocks: [
        { type: 'text', paragraphs: ['A **half step** (semitone) is the distance from one key to the very next key, black or white. A **whole step** (tone) is two half steps. **E–F** and **B–C** are half steps with no black key between them.'] },
        { type: 'piano-diagram', title: 'Half steps without a black key: E–F and B–C', range: [60, 72], highlight: notes('E4 F4 B4 C5'), labels: 'all' },
        { type: 'audio', title: 'Half step (E–F), then whole step (F–G)', preset: P, bpm: 70, events: melodyEvents([['E4', 1], ['F4', 1], ['r', 1], ['F4', 1], ['G4', 1]]) },
        { type: 'follow-notes', title: 'Chromatic walk: every half step from C to F', surface: 'piano', preset: P, range: [55, 72], targets: notes('C4 C#4 D4 D#4 E4 F4').map((midi) => ({ midi })) },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many half steps make a whole step?', options: ['1', '2', '3', '4'], answer: 1, explanation: 'Whole step = 2 half steps.' },
            { prompt: 'Which pair of white keys is a half step apart?', options: ['C–D', 'F–G', 'E–F', 'A–B'], answer: 2, explanation: 'There is no black key between E and F.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'major-scale',
      title: 'The major-scale formula',
      summary: 'W W H W W W H — in any key.',
      minutes: 10,
      blocks: [
        { type: 'text', paragraphs: ['Every major scale follows the same step pattern: **W W H W W W H**. Starting on C it uses only white keys. Starting on G, the pattern forces one black key: **F♯**.'] },
        { type: 'piano-diagram', title: 'C major', range: [60, 72], highlight: notes('C4 D4 E4 F4 G4 A4 B4 C5'), labels: 'all', play: 'melody' },
        { type: 'piano-diagram', title: 'G major — note the F♯', range: [67, 79], highlight: notes('G4 A4 B4 C5 D5 E5 F#5 G5'), labels: 'all', play: 'melody' },
        { type: 'follow-notes', title: 'Play the G major scale', surface: 'piano', preset: P, range: [60, 84], targets: notes('G4 A4 B4 C5 D5 E5 F#5 G5').map((midi) => ({ midi })) },
        {
          type: 'quiz',
          questions: [
            { prompt: 'The major-scale step pattern is…', options: ['W W H W W W H', 'W H W W H W W', 'H W W W H W W', 'W W W H W W H'], answer: 0, explanation: 'W W H W W W H.' },
            { prompt: 'Which black key belongs to G major?', options: ['B♭', 'F♯', 'C♯', 'E♭'], answer: 1, explanation: 'E → F♯ is the whole step required between degrees 6 and 7.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'building-triads',
      title: 'Building triads',
      summary: 'Major vs minor: one half step makes the difference.',
      minutes: 10,
      blocks: [
        { type: 'text', paragraphs: ['Stack two thirds and you get a **triad**. **Major** = major 3rd (4 half steps) + minor 3rd (3). **Minor** = minor 3rd (3) + major 3rd (4). Both span a perfect 5th (7 half steps).'] },
        { type: 'audio', title: 'C major, then C minor', preset: P, bpm: 60, events: chordEvents([[notes('C4 E4 G4'), 2, 'C'], [notes('C4 Eb4 G4'), 2, 'Cm']]) },
        { type: 'piano-diagram', title: 'A minor: A – C – E', range: [57, 72], highlight: notes('A3 C4 E4'), labels: 'all', play: 'chord' },
        { type: 'play-chord', title: 'Play A minor', surface: 'piano', preset: P, chord: 'Am', range: [55, 79] },
        { type: 'play-chord', title: 'Play E minor', surface: 'piano', preset: P, chord: 'Em', range: [55, 79] },
        {
          type: 'quiz',
          questions: [
            { prompt: 'A minor triad starts with which interval?', options: ['Major 3rd', 'Minor 3rd', 'Perfect 4th', 'Whole step'], answer: 1, explanation: 'Minor = minor 3rd on the bottom.' },
            { prompt: 'Listen. Major or minor?', options: ['Major', 'Minor'], answer: 1, explanation: 'A – C – E is A minor.', listen: notes('A3 C4 E4') },
          ],
        },
      ],
    }),
  ],
});
