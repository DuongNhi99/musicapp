import { course, lesson, type Course, type FollowTarget } from './types';
import { chordEvents, melodyEvents, notes } from './shapes';
import { nameToMidi } from '@/utils/music/notes';

/*
 * Beginner Piano — original sample course content written for MUSORA.
 * Melodies used: “Ode to Joy” (Beethoven, Symphony No. 9, 1824) and
 * “Hot Cross Buns” (traditional) — both in the public domain.
 * MIDI: C4 (middle C) = 60.
 */

const P = 'grand-piano' as const;

/** Right-hand finger number in C five-finger position (C=1 … G=5). */
const FINGER: Record<string, string> = { C: '1', D: '2', E: '3', F: '4', G: '5' };

function followMelody(names: string, withFingers = true): FollowTarget[] {
  return names
    .trim()
    .split(/\s+/)
    .map((n) => ({ midi: nameToMidi(n), label: withFingers ? FINGER[n[0]] : n.replace(/\d+$/, '') }));
}

/** Ode to Joy in C (melody + beats). */
const ODE: [string, number][] = [
  ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1],
  ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1],
  ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1],
  ['E4', 1.5], ['D4', 0.5], ['D4', 2],
  ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1],
  ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1],
  ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1],
  ['D4', 1.5], ['C4', 0.5], ['C4', 2],
];
const ODE_NOTES = ODE.map(([n]) => n).join(' ');

const C_LH = notes('C3 E3 G3');
const G_LH = notes('B2 D3 G3');

const HOT_CROSS_BUNS: [string, number][] = [
  ['E4', 1], ['D4', 1], ['C4', 2],
  ['E4', 1], ['D4', 1], ['C4', 2],
  ['C4', 0.5], ['C4', 0.5], ['C4', 0.5], ['C4', 0.5], ['D4', 0.5], ['D4', 0.5], ['D4', 0.5], ['D4', 0.5],
  ['E4', 1], ['D4', 1], ['C4', 2],
];

export const beginnerPiano: Course = course({
  id: 'piano-beginner',
  title: 'Beginner Piano',
  instrument: 'piano',
  level: 'Beginner',
  summary: 'Find your way around the keys, read your first notes and play Ode to Joy.',
  description:
    'Start piano from zero. You will learn how the keyboard is laid out, name every white key, play in C five-finger position, read the treble clef, count note values with a metronome, build major chords and finish with Beethoven’s “Ode to Joy” — first the melody, then with left-hand chords. Use a real keyboard or the on-screen piano; every exercise checks the keys you play.',
  prerequisites: ['A keyboard or piano is optional — the on-screen piano works for every exercise', 'No prior music knowledge needed'],
  tags: ['note names', 'five-finger position', 'treble clef', 'major chords', 'melody'],
  units: [
    { title: 'Finding your way around the keys', lessons: 4 },
    { title: 'Rhythm, chords and melodies', lessons: 4 },
  ],
  sample: true,
  lessons: [
    lesson({
      id: 'keyboard-geography',
      title: 'Keyboard geography',
      summary: 'Use the black-key groups to find any note instantly.',
      minutes: 10,
      blocks: [
        { type: 'video', title: 'Sitting at the piano', description: 'Bench height, posture, hand shape and a tour of the keyboard.', minutes: 4 },
        {
          type: 'text',
          title: 'A repeating pattern',
          paragraphs: [
            'The keyboard looks complicated, but it is one small pattern repeated: **black keys come in groups of two and three**. That pattern repeats every 12 keys (7 white + 5 black). The distance from one key to the next key with the same name is an **octave**.',
            'Keys further left sound lower; keys further right sound higher.',
          ],
        },
        {
          type: 'piano-diagram',
          title: 'Groups of two (amber) and three (blue) black keys',
          range: [48, 71],
          highlight: notes('C#3 D#3 C#4 D#4'),
          secondary: notes('F#3 G#3 A#3 F#4 G#4 A#4'),
          labels: 'c',
        },
        { type: 'text', paragraphs: ['**C** is always the white key just to the **left of a group of two** black keys. **F** is just to the left of a group of three. Find those two and you can find everything else.'] },
        { type: 'piano-diagram', title: 'Every C on this keyboard', range: [48, 72], highlight: notes('C3 C4 C5'), labels: 'c', play: 'melody', caption: 'Each C is one octave higher than the last.' },
        { type: 'listen-repeat', title: 'Echo the octaves', instructions: 'Listen to three Cs climbing in octaves, then play them.', surface: 'piano', preset: P, phrase: notes('C3 C4 C5'), bpm: 72, range: [48, 72] },
        {
          type: 'follow-notes',
          title: 'Find the Cs and Fs',
          instructions: 'Play each highlighted key, using the black-key groups to find it.',
          surface: 'piano',
          preset: P,
          range: [48, 72],
          targets: followMelody('C3 F3 C4 F4 C5', false),
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Black keys are arranged in groups of…', options: ['Two and three', 'Three and four', 'Always two', 'Five'], answer: 0, explanation: 'Groups of two and three, repeating every octave.' },
            { prompt: 'Where is C?', options: ['Left of a group of three black keys', 'Left of a group of two black keys', 'Between two black keys', 'Right of a group of three'], answer: 1, explanation: 'C sits immediately left of the two-black-key group.' },
            { prompt: 'How many keys (white and black) are in one octave?', options: ['7', '8', '12', '10'], answer: 2, explanation: '7 white + 5 black = 12 different keys before the pattern repeats.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'middle-c-note-names',
      title: 'Middle C & note names',
      summary: 'Name every white key with the musical alphabet.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Music uses only seven letters: **A B C D E F G**, then it starts again. On the piano we usually count from C: **C D E F G A B C**.',
            '**Middle C** is the C nearest the middle of the keyboard. In scientific pitch notation it is called **C4** — the number tells you the octave, and it goes up by one at every C.',
          ],
        },
        { type: 'piano-diagram', title: 'One octave from middle C', range: [60, 72], highlight: notes('C4 D4 E4 F4 G4 A4 B4 C5'), labels: 'all', play: 'melody' },
        { type: 'callout', tone: 'tip', title: 'Landmarks', text: 'D sits between the two black keys. G and A sit inside the group of three. Use these as anchors.' },
        { type: 'follow-notes', title: 'Walk up the white keys', instructions: 'Play each highlighted key from middle C up to the next C.', surface: 'piano', preset: P, range: [55, 77], targets: followMelody('C4 D4 E4 F4 G4 A4 B4 C5', false) },
        { type: 'listen-repeat', title: 'Echo: C – D – E', surface: 'piano', preset: P, phrase: notes('C4 D4 E4'), bpm: 80, range: [55, 77] },
        { type: 'listen-repeat', title: 'Echo: G – A – B – C', surface: 'piano', preset: P, phrase: notes('G4 A4 B4 C5'), bpm: 80, range: [55, 77] },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which white key sits between the two black keys?', options: ['C', 'D', 'E', 'G'], answer: 1, explanation: 'D is in the middle of the two-black-key group.' },
            { prompt: 'What comes after G in the musical alphabet?', options: ['H', 'A', 'F', 'C'], answer: 1, explanation: 'The alphabet wraps around: … F G A B …' },
            { prompt: 'Middle C is written as…', options: ['C3', 'C4', 'C5', 'C0'], answer: 1, explanation: 'Middle C is C4 in scientific pitch notation.' },
            { prompt: 'Listen. Which note is this?', options: ['C', 'E', 'G', 'A'], answer: 2, explanation: 'You heard G4.', listen: [nameToMidi('G4')] },
          ],
        },
      ],
    }),

    lesson({
      id: 'five-finger-position',
      title: 'C five-finger position',
      summary: 'Place your right hand on C–G and play your first patterns.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Piano fingers are numbered **1 = thumb, 2 = index, 3 = middle, 4 = ring, 5 = pinky** — on both hands.',
            'In **C position**, the right-hand thumb rests on middle C and each finger takes the next white key: **C D E F G = 1 2 3 4 5**. You can play many simple melodies without moving your hand.',
          ],
        },
        { type: 'piano-diagram', title: 'Right hand in C position', range: [60, 67], highlight: notes('C4 D4 E4 F4 G4'), labels: 'all', play: 'melody' },
        { type: 'list', title: 'Hand shape', items: ['Curve the fingers as if holding a ball.', 'Play on the fingertips; keep the thumb on its side edge.', 'Keep the wrist level and relaxed — not dropping below the keys.'] },
        { type: 'audio', title: 'Up and down the five notes', preset: P, bpm: 80, events: melodyEvents([['C4', 1], ['D4', 1], ['E4', 1], ['F4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 2]]) },
        { type: 'follow-notes', title: 'Five-finger warm-up', instructions: 'The label on each target is the finger to use.', surface: 'piano', preset: P, range: [55, 72], targets: followMelody('C4 D4 E4 F4 G4 F4 E4 D4 C4') },
        { type: 'listen-repeat', title: 'Echo: three steps', surface: 'piano', preset: P, phrase: notes('C4 D4 E4 D4 C4'), bpm: 88, range: [55, 72] },
        { type: 'listen-repeat', title: 'Echo: a small leap', surface: 'piano', preset: P, phrase: notes('E4 G4 F4 D4 C4'), bpm: 88, range: [55, 72] },
        {
          type: 'quiz',
          questions: [
            { prompt: 'In C position, which finger plays F?', options: ['2', '3', '4', '5'], answer: 2, explanation: 'C D E F G = 1 2 3 4 5, so F is finger 4.' },
            { prompt: 'Finger 1 is…', options: ['The pinky', 'The thumb', 'The index finger', 'The middle finger'], answer: 1, explanation: 'On piano the thumb is 1.' },
            { prompt: 'Your wrist should be…', options: ['Dropped below the keys', 'Level and relaxed', 'Raised high', 'Locked stiff'], answer: 1, explanation: 'A level, relaxed wrist lets the fingers move freely.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'treble-clef-basics',
      title: 'Reading the treble clef',
      summary: 'Lines, spaces and middle C on the staff.',
      minutes: 14,
      blocks: [
        { type: 'video', title: 'Reading notes on the staff', description: 'How the five-line staff maps onto the keyboard.', minutes: 4 },
        {
          type: 'text',
          paragraphs: [
            'Music is written on a **staff** of five lines and four spaces. The **treble clef** (also called the G clef) curls around the second line from the bottom, marking it as **G4** — the G just above middle C.',
            'Each line or space is the next letter of the alphabet. Moving from a line to the space just above it is one step up on the white keys.',
          ],
        },
        { type: 'staff', title: 'The lines: E G B D F', notes: ['E4', 'G4', 'B4', 'D5', 'F5'], showNames: true, playable: true, caption: '“Every Good Boy Does Fine.”' },
        { type: 'staff', title: 'The spaces: F A C E', notes: ['F4', 'A4', 'C5', 'E5'], showNames: true, playable: true, caption: 'The spaces spell “FACE”.' },
        { type: 'staff', title: 'Middle C sits on a ledger line', notes: ['C4', 'D4', 'E4', 'F4', 'G4'], showNames: true, playable: true, caption: 'A short extra line below the staff holds middle C. D4 hangs just below the bottom line.' },
        { type: 'follow-notes', title: 'Read and play', instructions: 'Play the notes from the last staff example: C D E F G.', surface: 'piano', preset: P, range: [55, 79], targets: followMelody('C4 D4 E4 F4 G4 E4 C4') },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Name this note.', staff: ['G4'], options: ['E', 'G', 'B', 'F'], answer: 1, explanation: 'Second line from the bottom — the line the treble clef curls around — is G.' },
            { prompt: 'Name this note.', staff: ['A4'], options: ['A', 'F', 'C', 'B'], answer: 0, explanation: 'The second space is A (F-A-C-E).' },
            { prompt: 'Name this note.', staff: ['C4'], options: ['E', 'A', 'Middle C', 'D'], answer: 2, explanation: 'One ledger line below the staff is middle C.' },
            { prompt: 'Name this note.', staff: ['E5'], options: ['E', 'F', 'D', 'C'], answer: 0, explanation: 'The top space spells the last letter of FACE: E.' },
            { prompt: 'Name this note.', staff: ['D5'], options: ['B', 'C', 'D', 'F'], answer: 2, explanation: 'Fourth line: E G B **D** F.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'note-values-counting',
      title: 'Steady beat & note values',
      summary: 'Whole, half and quarter notes — counted with a metronome.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Notes tell you **how long** to hold a key. In 4/4 time we count **1 2 3 4** in every bar:',
          ],
        },
        { type: 'list', items: ['**Quarter note** = 1 beat', '**Half note** = 2 beats', '**Whole note** = 4 beats (a full bar)', '**Eighth notes** = ½ beat each, counted “1 &”'] },
        {
          type: 'audio',
          title: 'Quarters, halves and a whole note',
          description: 'One bar of each, with the metronome counting.',
          preset: P,
          bpm: 80,
          metronome: true,
          countIn: 4,
          events: melodyEvents([['C4', 1], ['C4', 1], ['C4', 1], ['C4', 1], ['E4', 2], ['E4', 2], ['G4', 4]]),
        },
        { type: 'callout', tone: 'tip', text: 'Count out loud. It feels silly at first, but it is the fastest way to build steady time.' },
        { type: 'audio', title: 'Hot Cross Buns (traditional)', description: 'Mixes quarter, half and eighth notes. Play along with the metronome.', preset: P, bpm: 84, metronome: true, countIn: 4, loop: true, mode: 'practice', events: melodyEvents(HOT_CROSS_BUNS) },
        { type: 'follow-notes', title: 'Play Hot Cross Buns', instructions: 'Follow the highlighted keys; the label is the finger in C position.', surface: 'piano', preset: P, range: [55, 72], targets: followMelody(HOT_CROSS_BUNS.map(([n]) => n).join(' ')) },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many beats does a half note last in 4/4?', options: ['1', '2', '3', '4'], answer: 1, explanation: 'Half note = 2 beats.' },
            { prompt: 'How many quarter notes fit in one bar of 4/4?', options: ['2', '3', '4', '8'], answer: 2, explanation: 'Four beats per bar, one beat each.' },
            { prompt: 'Two eighth notes equal…', options: ['A quarter note', 'A half note', 'A whole note', 'Half a quarter'], answer: 0, explanation: '½ + ½ = 1 beat.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'major-chords',
      title: 'Major chords: C, F and G',
      summary: 'Build major triads from intervals and play the three primary chords in C.',
      minutes: 14,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A **triad** is three notes stacked in thirds: a **root**, a **3rd** and a **5th**. For a **major** triad, count **4 half steps** from the root to the 3rd, then **3 more** to the 5th.',
            'C major = **C E G**. Using fingers **1-3-5** of the right hand makes these chords easy to grab.',
          ],
        },
        { type: 'piano-diagram', title: 'C major: C – E – G', range: [60, 72], highlight: notes('C4 E4 G4'), labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'F major: F – A – C', range: [60, 77], highlight: notes('F4 A4 C5'), labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'G major: G – B – D', range: [60, 77], highlight: notes('G4 B4 D5'), labels: 'all', play: 'chord' },
        { type: 'audio', title: 'C – F – G – C', description: 'The I, IV and V chords of C major — the backbone of countless songs.', preset: P, bpm: 72, events: chordEvents([[notes('C4 E4 G4'), 2, 'C'], [notes('F4 A4 C5'), 2, 'F'], [notes('G4 B4 D5'), 2, 'G'], [notes('C4 E4 G4'), 4, 'C']]) },
        { type: 'callout', tone: 'info', text: 'Not every major chord is all white keys: D major is D – F♯ – A. The 4 + 3 half-step rule always works.' },
        { type: 'play-chord', title: 'Play C major', instructions: 'Tap the keys of the chord (each tap toggles a key), then press Check. With a MIDI keyboard or multi-touch you can also hold them together.', surface: 'piano', preset: P, chord: 'C', range: [55, 79] },
        { type: 'play-chord', title: 'Play F major', surface: 'piano', preset: P, chord: 'F', range: [55, 79] },
        { type: 'play-chord', title: 'Play G major', surface: 'piano', preset: P, chord: 'G', range: [55, 79] },
        { type: 'play-chord', title: 'Bonus: D major', instructions: 'Use the 4 + 3 half-step rule to find it.', surface: 'piano', preset: P, chord: 'D', range: [55, 79] },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many half steps from the root to the major 3rd?', options: ['3', '4', '5', '7'], answer: 1, explanation: 'Major 3rd = 4 half steps. (A minor 3rd is 3.)' },
            { prompt: 'Which notes form F major?', options: ['F A C', 'F A♭ C', 'F G C', 'F B D'], answer: 0, explanation: 'F + 4 half steps = A, + 3 more = C.' },
            { prompt: 'Which major chord needs a black key?', options: ['C', 'F', 'G', 'D'], answer: 3, explanation: 'D major = D F♯ A.' },
            { prompt: 'Listen. Is this chord C major or C minor?', options: ['C major', 'C minor'], answer: 0, explanation: 'C – E – G: the major 3rd gives the bright sound.', listen: notes('C4 E4 G4') },
          ],
        },
      ],
    }),

    lesson({
      id: 'ode-to-joy',
      title: 'Melody: Ode to Joy',
      summary: 'Play Beethoven’s famous theme in C position with Follow Notes.',
      minutes: 15,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'This theme comes from the last movement of Beethoven’s **Symphony No. 9** (1824) and is in the public domain. In C it fits entirely inside the five-finger position — your hand never has to move.',
          ],
        },
        { type: 'staff', title: 'First phrase', notes: ['E4', 'E4', 'F4', 'G4', 'G4', 'F4', 'E4', 'D4'], showNames: true, playable: true },
        { type: 'callout', tone: 'tip', title: 'Fingering', text: 'C D E F G = 1 2 3 4 5. The melody starts on E with finger 3.' },
        { type: 'audio', title: 'Listen: Ode to Joy', preset: P, bpm: 100, events: melodyEvents(ODE) },
        { type: 'listen-repeat', title: 'Echo the first phrase', instructions: 'Listen to eight notes, then play them back.', surface: 'piano', preset: P, phrase: notes('E4 E4 F4 G4 G4 F4 E4 D4'), bpm: 100, range: [55, 72] },
        { type: 'listen-repeat', title: 'Echo the answer phrase', surface: 'piano', preset: P, phrase: notes('C4 C4 D4 E4 D4 C4 C4'), bpm: 100, range: [55, 72] },
        { type: 'follow-notes', title: 'Play the whole melody', instructions: 'The next key is highlighted with its finger number. Take your time — rhythm comes later.', surface: 'piano', preset: P, range: [55, 72], targets: followMelody(ODE_NOTES) },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which note does Ode to Joy start on (in C)?', options: ['C', 'D', 'E', 'G'], answer: 2, explanation: 'E E F G …', listen: notes('E4 E4 F4 G4') },
            { prompt: 'Who composed this theme?', options: ['Mozart', 'Beethoven', 'Bach', 'Chopin'], answer: 1, explanation: 'Ludwig van Beethoven, Symphony No. 9.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'melody-and-chords',
      title: 'Adding left-hand chords',
      summary: 'Accompany Ode to Joy with C and G chords in the left hand.',
      minutes: 16,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Your left hand can accompany the melody with two chords. **C major** (C3 E3 G3) and **G major** played as **B2 D3 G3** — an *inversion*: the same three notes rearranged so your hand barely moves between the chords.',
            'Change chord once per bar: **C | G | C | G | C | G | C | G C**.',
          ],
        },
        { type: 'piano-diagram', title: 'Left hand: C major', range: [43, 60], highlight: C_LH, labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'Left hand: G major (B – D – G)', range: [43, 60], highlight: G_LH, labels: 'all', play: 'chord', caption: 'G stays put; E moves down to D and C moves down to B.' },
        {
          type: 'audio',
          title: 'Ode to Joy with chords',
          preset: P,
          bpm: 96,
          events: [
            ...melodyEvents(ODE),
            ...chordEvents([
              [C_LH, 4, 'C'], [G_LH, 4, 'G'], [C_LH, 4, 'C'], [G_LH, 4, 'G'],
              [C_LH, 4, 'C'], [G_LH, 4, 'G'], [C_LH, 4, 'C'], [G_LH, 2, 'G'], [C_LH, 2, 'C'],
            ]),
          ],
        },
        { type: 'play-chord', title: 'Left hand: C major', surface: 'piano', preset: P, chord: 'C', range: [43, 65] },
        { type: 'play-chord', title: 'Left hand: G major', instructions: 'Any inversion is accepted — try B D G.', surface: 'piano', preset: P, chord: 'G', range: [43, 65] },
        { type: 'audio', title: 'Play-along: chords only (looping)', description: 'Play the melody with your right hand over this backing.', preset: P, bpm: 84, metronome: true, countIn: 4, loop: true, mode: 'practice', events: chordEvents([[C_LH, 4, 'C'], [G_LH, 4, 'G'], [C_LH, 4, 'C'], [G_LH, 4, 'G']]) },
        { type: 'follow-notes', title: 'Melody once more', surface: 'piano', preset: P, range: [55, 72], targets: followMelody(ODE_NOTES) },
        {
          type: 'quiz',
          title: 'Course check',
          questions: [
            { prompt: 'B – D – G is which chord?', options: ['B minor', 'G major (inverted)', 'D major', 'E minor'], answer: 1, explanation: 'Same notes as G – B – D, rearranged: an inversion of G major.' },
            { prompt: 'Why use an inversion in the left hand?', options: ['It is louder', 'It keeps the hand close to the previous chord', 'It changes the chord quality', 'It is required by the key'], answer: 1, explanation: 'Inversions minimise hand movement between chords.' },
            { prompt: 'How many half steps from G to B?', options: ['3', '4', '5', '2'], answer: 1, explanation: 'G → B is a major 3rd (4 half steps), so G – B – D is major.' },
            { prompt: 'Name this note.', staff: ['F4'], options: ['F', 'E', 'G', 'A'], answer: 0, explanation: 'Bottom space = F (F-A-C-E).' },
            { prompt: 'Which finger plays G in right-hand C position?', options: ['3', '4', '5', '1'], answer: 2, explanation: 'C D E F G = 1 2 3 4 5.' },
          ],
        },
      ],
    }),
  ],
});
