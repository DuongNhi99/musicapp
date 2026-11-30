import { course, lesson, type Course } from './types';
import { melodyEvents, strumEvents } from './shapes';

/*
 * Intermediate Guitar — original sample content written for MUSORA.
 * Standard tuning E2 A2 D3 G3 B3 E4 = MIDI 40 45 50 55 59 64 (string 0 = low E).
 */

const G = 'acoustic-guitar' as const;
const EG = 'electric-guitar' as const;

export const intermediateGuitar: Course = course({
  id: 'guitar-intermediate',
  title: 'Intermediate Guitar',
  instrument: 'guitar',
  level: 'Intermediate',
  summary: 'Barre chords, seventh chords, the minor pentatonic box and your first blues solo.',
  description:
    'For players who can switch between the open chords. You will learn the two movable barre shapes that unlock every major and minor chord, the colour of seventh chords, the most-used soloing scale in rock and blues, and how to improvise over a 12-bar blues with a real backing track. Exercises check every string you play.',
  prerequisites: ['Beginner Guitar (or the open chords Em, Am, C, G, D)', 'Comfortable strumming at about 80 BPM'],
  tags: ['barre chords', 'soloing', 'blues'],
  sample: true,
  lessons: [
    lesson({
      id: 'gi-barre-chords',
      title: 'Barre chords: the E and A shapes',
      summary: 'Two movable shapes give you every major and minor chord.',
      minutes: 15,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A **barre** chord uses your index finger as a movable capo across the strings. Your other fingers form an open-chord shape above it.',
            '**E-shape:** the open E (or Em) shape moved up the neck, with the root on the **low E string**. At fret 1 it is **F**; at fret 3 it is **G**.',
            '**A-shape:** the open A (or Am) shape moved up, with the root on the **A string** and the low E muted. At fret 2 it is **B**; **Bm** is the most common first A-shape chord.',
          ],
        },
        { type: 'chord-diagram', instrument: 'guitar', chords: ['F', 'Bm', 'Bb', 'Fm'], caption: 'Tap a diagram to strum it. The barre is shown as a bar across the strings.', playable: true },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Getting a clean barre',
          text: 'Roll the index finger slightly onto its bony edge, keep it just behind the fret, and let the weight of your arm (not just the thumb) do the pressing. Check each string one at a time.',
        },
        { type: 'video', title: 'Barre technique close-up', description: 'Index finger placement, thumb position and a string-by-string check.', minutes: 5 },
        { type: 'play-chord', title: 'Play F major (E-shape, fret 1)', instructions: 'Fret every string you want to sound; untouched strings stay silent. The lowest note must be the root, F.', surface: 'guitar', preset: G, chord: 'F', frets: 8 },
        { type: 'play-chord', title: 'Play B minor (A-shape, fret 2)', instructions: 'Leave the low E string unplayed.', surface: 'guitar', preset: G, chord: 'Bm', frets: 8 },
        { type: 'play-chord', title: 'Move it: G major at fret 3', instructions: 'Same E-shape as F, two frets higher.', surface: 'guitar', preset: G, chord: 'G', frets: 8 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'An E-shape barre chord has its root on which string?', options: ['Low E', 'A', 'D', 'High E'], answer: 0, explanation: 'The E shape keeps its root on the 6th (low E) string.' },
            { prompt: 'Which chord is an E-shape barre at fret 5?', options: ['G', 'A', 'B', 'C'], answer: 1, explanation: 'Low E string, fret 5 is A — so the chord is A major.' },
            { prompt: 'An A-shape minor barre at fret 7 is…', options: ['Am', 'Dm', 'Em', 'Bm'], answer: 2, explanation: 'A string fret 7 is E, so the chord is Em.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'gi-seventh-chords',
      title: 'Seventh chords and their colours',
      summary: 'Major 7, minor 7 and dominant 7 — and a ii–V–I.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Adding the 7th note of the scale to a triad gives a four-note **seventh chord**. Three types cover most music:',
            '**Major 7 (maj7)** — dreamy and relaxed (1 3 5 7). **Minor 7 (m7)** — smooth and mellow (1 ♭3 5 ♭7). **Dominant 7 (7)** — bluesy and restless; it wants to resolve (1 3 5 ♭7).',
          ],
        },
        { type: 'chord-diagram', instrument: 'guitar', chords: ['Cmaj7', 'Am7', 'Dm7', 'G7'], playable: true },
        {
          type: 'audio',
          title: 'Hear the difference: C → Cmaj7 → C7',
          description: 'Only one note changes each time — listen to the colour.',
          preset: G,
          bpm: 70,
          events: strumEvents([{ symbol: 'C', bars: 1 }, { symbol: 'Cmaj7', bars: 1 }, { symbol: 'C7', bars: 1 }], 'D-------', 0.5),
        },
        {
          type: 'audio',
          title: 'A ii–V–I in C: Dm7 – G7 – Cmaj7',
          description: 'The most common cadence in jazz and soul.',
          preset: G,
          bpm: 84,
          metronome: true,
          countIn: 4,
          loop: true,
          pattern: { labels: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], stepBeats: 0.5 },
          events: strumEvents([{ symbol: 'Dm7', bars: 1 }, { symbol: 'G7', bars: 1 }, { symbol: 'Cmaj7', bars: 2 }], 'D-DU-UDU', 0.5),
          mode: 'practice',
        },
        { type: 'play-chord', title: 'Play Am7', surface: 'guitar', preset: G, chord: 'Am7', frets: 5 },
        { type: 'play-chord', title: 'Play G7', surface: 'guitar', preset: G, chord: 'G7', frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which seventh chord contains a major 3rd and a minor 7th?', options: ['maj7', 'm7', 'Dominant 7', 'm7♭5'], answer: 2, explanation: 'Dominant 7 = major triad + ♭7, e.g. G B D F.' },
            { prompt: 'What are the notes of Am7?', options: ['A C E G', 'A C♯ E G', 'A C E G♯', 'A C♯ E G♯'], answer: 0, explanation: 'Minor triad A C E plus the minor 7th G.' },
            { prompt: 'In C major, the V7 chord is…', options: ['G7', 'Gmaj7', 'Dm7', 'F7'], answer: 0, explanation: 'Built on the 5th degree (G) with notes from C major: G B D F.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'gi-pentatonic-box',
      title: 'The minor pentatonic “box”',
      summary: 'A minor pentatonic at the 5th fret — the most-used soloing shape.',
      minutes: 15,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'The **minor pentatonic** scale has five notes: 1 ♭3 4 5 ♭7. In A that is **A C D E G**.',
            'At the 5th fret it forms a compact “box”: two notes per string, played with the **index finger on fret 5** and the **ring or pinky on frets 7–8**. The amber dots are the root, A; blue dots are the other scale notes.',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'A minor pentatonic, box 1 (frets 5–8)',
          instrument: 'guitar',
          frets: 10,
          noteLabels: 'marked',
          marks: [
            { string: 0, fret: 5, label: 'A', tone: 'root' },
            { string: 0, fret: 8, label: 'C', tone: 'blue' },
            { string: 1, fret: 5, label: 'D', tone: 'blue' },
            { string: 1, fret: 7, label: 'E', tone: 'blue' },
            { string: 2, fret: 5, label: 'G', tone: 'blue' },
            { string: 2, fret: 7, label: 'A', tone: 'root' },
            { string: 3, fret: 5, label: 'C', tone: 'blue' },
            { string: 3, fret: 7, label: 'D', tone: 'blue' },
            { string: 4, fret: 5, label: 'E', tone: 'blue' },
            { string: 4, fret: 8, label: 'G', tone: 'blue' },
            { string: 5, fret: 5, label: 'A', tone: 'root' },
            { string: 5, fret: 8, label: 'C', tone: 'blue' },
          ],
          caption: 'Tap any dot to hear it.',
        },
        {
          type: 'follow-notes',
          title: 'Play the box ascending',
          instructions: 'Low E string to high E string, two notes per string. The label is the note name.',
          surface: 'guitar',
          preset: EG,
          frets: 10,
          targets: [
            { midi: 45, string: 0, fret: 5, label: 'A' },
            { midi: 48, string: 0, fret: 8, label: 'C' },
            { midi: 50, string: 1, fret: 5, label: 'D' },
            { midi: 52, string: 1, fret: 7, label: 'E' },
            { midi: 55, string: 2, fret: 5, label: 'G' },
            { midi: 57, string: 2, fret: 7, label: 'A' },
            { midi: 60, string: 3, fret: 5, label: 'C' },
            { midi: 62, string: 3, fret: 7, label: 'D' },
            { midi: 64, string: 4, fret: 5, label: 'E' },
            { midi: 67, string: 4, fret: 8, label: 'G' },
            { midi: 69, string: 5, fret: 5, label: 'A' },
            { midi: 72, string: 5, fret: 8, label: 'C' },
          ],
        },
        {
          type: 'tab',
          title: 'Lick 1: down from the top',
          instrument: 'guitar',
          bpm: 80,
          notes: [
            { string: 5, fret: 8, beat: 0, beats: 0.5 },
            { string: 5, fret: 5, beat: 0.5, beats: 0.5 },
            { string: 4, fret: 8, beat: 1, beats: 0.5 },
            { string: 4, fret: 5, beat: 1.5, beats: 0.5 },
            { string: 3, fret: 7, beat: 2, beats: 2 },
          ],
          caption: 'C A G E D — finish on D and let it ring.',
        },
        { type: 'listen-repeat', title: 'Echo lick 1', instructions: 'Listen, then play it back in the box.', surface: 'guitar', preset: EG, phrase: [72, 69, 67, 64, 62], bpm: 80, frets: 10 },
        { type: 'listen-repeat', title: 'Echo lick 2: the root resolution', instructions: 'E – G – A on the B and high E strings.', surface: 'guitar', preset: EG, phrase: [64, 67, 69], bpm: 80, frets: 10 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which notes are in A minor pentatonic?', options: ['A B C D E', 'A C D E G', 'A C E G B', 'A D E F G'], answer: 1, explanation: '1 ♭3 4 5 ♭7 from A: A C D E G.' },
            { prompt: 'Where is the root in box 1 at the 5th fret?', options: ['Low E fret 5, D string fret 7, high E fret 5', 'A string fret 5 only', 'B string fret 8', 'G string fret 5'], answer: 0, explanation: 'Three A notes: low E 5, D 7 and high E 5.' },
            { prompt: 'Move box 1 to the 3rd fret and it becomes…', options: ['G minor pentatonic', 'B minor pentatonic', 'C minor pentatonic', 'F minor pentatonic'], answer: 0, explanation: 'Low E string fret 3 is G, so the box is G minor pentatonic.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'gi-blues-solo',
      title: 'Your first 12-bar blues solo',
      summary: 'A7 – D7 – E7, the blue note, and jamming with a backing track.',
      minutes: 15,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'The **12-bar blues** in A uses three dominant-7th chords: **A7** (I), **D7** (IV) and **E7** (V). A common form: 4 bars A7 · 2 bars D7 · 2 bars A7 · 1 bar E7 · 1 bar D7 · 2 bars A7.',
            'Adding the **♭5** (E♭) to the minor pentatonic gives the **blues scale**: A C D E♭ E G. Use the ♭5 as a passing note — it sounds tense on its own and great on the way to E or D.',
          ],
        },
        {
          type: 'audio',
          title: '12-bar blues rhythm part (shuffle feel, straight eighths here)',
          preset: G,
          bpm: 90,
          metronome: true,
          countIn: 4,
          events: strumEvents(
            [
              { symbol: 'A7', bars: 4 },
              { symbol: 'D7', bars: 2 },
              { symbol: 'A7', bars: 2 },
              { symbol: 'E7', bars: 1 },
              { symbol: 'D7', bars: 1 },
              { symbol: 'A7', bars: 2 },
            ],
            'D-D-D-D-',
            0.5,
          ),
        },
        {
          type: 'fretboard-diagram',
          title: 'A blues scale (box 1 + ♭5)',
          instrument: 'guitar',
          frets: 10,
          noteLabels: 'marked',
          marks: [
            { string: 0, fret: 5, label: 'A', tone: 'root' },
            { string: 0, fret: 8, label: 'C', tone: 'blue' },
            { string: 1, fret: 5, label: 'D', tone: 'blue' },
            { string: 1, fret: 6, label: 'E♭', tone: 'green' },
            { string: 1, fret: 7, label: 'E', tone: 'blue' },
            { string: 2, fret: 5, label: 'G', tone: 'blue' },
            { string: 2, fret: 7, label: 'A', tone: 'root' },
            { string: 3, fret: 5, label: 'C', tone: 'blue' },
            { string: 3, fret: 7, label: 'D', tone: 'blue' },
            { string: 3, fret: 8, label: 'E♭', tone: 'green' },
            { string: 4, fret: 5, label: 'E', tone: 'blue' },
            { string: 4, fret: 8, label: 'G', tone: 'blue' },
            { string: 5, fret: 5, label: 'A', tone: 'root' },
            { string: 5, fret: 8, label: 'C', tone: 'blue' },
          ],
          caption: 'Amber = root A · blue = pentatonic notes · green = the ♭5 “blue note”.',
        },
        {
          type: 'follow-notes',
          title: 'Blues-scale run: D – E♭ – E – G – A',
          surface: 'guitar',
          preset: EG,
          frets: 10,
          targets: [
            { midi: 50, string: 1, fret: 5, label: 'D' },
            { midi: 51, string: 1, fret: 6, label: 'E♭' },
            { midi: 52, string: 1, fret: 7, label: 'E' },
            { midi: 55, string: 2, fret: 5, label: 'G' },
            { midi: 57, string: 2, fret: 7, label: 'A' },
          ],
        },
        {
          type: 'audio',
          title: 'Example phrase over A7',
          description: 'Call and response: a short phrase, then space.',
          preset: EG,
          bpm: 90,
          events: melodyEvents([
            ['C4', 0.5],
            ['A3', 0.5],
            ['C4', 0.5],
            ['D4', 0.5],
            ['Eb4', 0.5],
            ['E4', 1.5],
            ['r', 2],
          ]),
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Jam with a real backing track',
          text: '“Front Porch Shuffle” is a 12-bar blues in A at 90 BPM with separate drums, bass and organ. Open it in the Jam Studio, loop it and improvise with the box.',
          link: { to: '/jam-studio?track=front-porch-shuffle', label: 'Open the blues backing track' },
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which chords make up a 12-bar blues in A?', options: ['Am Dm Em', 'A7 D7 E7', 'Amaj7 Dmaj7 Emaj7', 'A D G'], answer: 1, explanation: 'I7, IV7 and V7 — all dominant sevenths.' },
            { prompt: 'What note turns A minor pentatonic into the A blues scale?', options: ['B', 'E♭ (♭5)', 'F', 'G♯'], answer: 1, explanation: 'The ♭5 “blue note”.' },
            { prompt: 'In the common 12-bar form, which chord is in bar 9?', options: ['A7', 'D7', 'E7', 'It varies randomly'], answer: 2, explanation: 'Bar 9 is the V chord, E7; bar 10 goes back to D7.' },
          ],
        },
      ],
    }),
  ],
});
