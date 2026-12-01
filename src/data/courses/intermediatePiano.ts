import { course, lesson, type Course } from './types';
import { chordEvents, melodyEvents } from './shapes';

/*
 * Intermediate Piano — original sample content written for MUSORA.
 * MIDI: C3 = 48, C4 (middle C) = 60, C5 = 72.
 */

const P = 'grand-piano' as const;

// C major and its inversions (right hand, around middle C)
const C_ROOT = [60, 64, 67];
const C_FIRST = [64, 67, 72];
const C_SECOND = [55, 60, 64];
// voice-led I – IV – V – I in C: C, F/C, G/B, C
const VL_C = [60, 64, 67];
const VL_F = [60, 65, 69];
const VL_G = [59, 62, 67];

export const intermediatePiano: Course = course({
  id: 'piano-intermediate',
  title: 'Intermediate Piano',
  instrument: 'piano',
  level: 'Intermediate',
  summary: 'Inversions and voice leading, left-hand patterns, seventh chords and scale fingering.',
  description:
    'For players who can read simple melodies and play major chords in root position. You will learn to connect chords smoothly with inversions, give your left hand real accompaniment patterns, play the ii–V–I with seventh chords and shell voicings, and finger major scales properly with the thumb-under technique.',
  prerequisites: ['Beginner Piano (or: middle C, five-finger position, C/F/G major chords)'],
  tags: ['inversions', 'accompaniment', 'seventh chords', 'technique'],
  sample: true,
  lessons: [
    lesson({
      id: 'pi-inversions',
      title: 'Inversions & smooth voice leading',
      summary: 'Same chord, different bottom note — and why it makes changes easier.',
      minutes: 14,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'A chord is **inverted** when a note other than the root is at the bottom. C major (C E G) has three positions: **root position** C–E–G, **1st inversion** E–G–C and **2nd inversion** G–C–E.',
            'Inversions let your hand **move as little as possible** between chords. Moving from C to F, keep the shared C and move the other two notes up a step: C–E–G → C–F–A. That is **voice leading**.',
          ],
        },
        { type: 'piano-diagram', title: 'C major — root position', range: [48, 84], highlight: C_ROOT, labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'C major — 1st inversion (E at the bottom)', range: [48, 84], highlight: C_FIRST, labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'C major — 2nd inversion (G at the bottom)', range: [48, 84], highlight: C_SECOND, labels: 'all', play: 'chord' },
        {
          type: 'audio',
          title: 'Jumping vs voice-led: I – IV – V – I',
          description: 'First every chord in root position, then the voice-led version (C, F/C, G/B, C). Hear how much smoother the second one is.',
          preset: P,
          bpm: 72,
          events: chordEvents([
            [[60, 64, 67], 2, 'C'],
            [[65, 69, 72], 2, 'F'],
            [[67, 71, 74], 2, 'G'],
            [[60, 64, 67], 2, 'C'],
            [VL_C, 2, 'C'],
            [VL_F, 2, 'F/C'],
            [VL_G, 2, 'G/B'],
            [VL_C, 2, 'C'],
          ]),
        },
        { type: 'play-chord', title: 'Play F major in any inversion', instructions: 'Tap the keys of F major (F A C) — any inversion counts.', surface: 'piano', preset: P, chord: 'F', range: [55, 79] },
        { type: 'play-chord', title: 'Play G major in any inversion', surface: 'piano', preset: P, chord: 'G', range: [55, 79] },
        {
          type: 'follow-notes',
          title: 'Voice leading, one note at a time',
          instructions: 'Play the voice-led progression from the bottom note up: C chord, F/C, G/B, C.',
          surface: 'piano',
          preset: P,
          range: [55, 79],
          targets: [...VL_C, ...VL_F, ...VL_G, ...VL_C].map((midi) => ({ midi })),
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which note is at the bottom of a 1st-inversion C major chord?', options: ['C', 'E', 'G', 'B'], answer: 1, explanation: '1st inversion puts the 3rd (E) in the bass: E–G–C.' },
            { prompt: 'Moving C (C E G) to F with good voice leading, which note stays put?', options: ['C', 'E', 'G', 'None'], answer: 0, explanation: 'C is common to both chords; E→F and G→A move by step.' },
            { prompt: 'G/B means…', options: ['G major with B in the bass', 'G minor', 'B minor with G in the bass', 'G7'], answer: 0, explanation: 'The note after the slash is the bass note — here the 1st inversion of G.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'pi-left-hand',
      title: 'Left-hand accompaniment patterns',
      summary: 'Block chords, broken chords and the Alberti bass.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Your left hand sets the groove. Three essential patterns, shown on C major:',
            '**Block chords** — all notes together on the beat. **Broken chord** — the notes one after another (C–E–G–E). **Alberti bass** — bottom, top, middle, top (C–G–E–G), the classic Classical-era pattern.',
          ],
        },
        {
          type: 'audio',
          title: 'Block chords → broken chords → Alberti bass',
          preset: P,
          bpm: 84,
          events: [
            ...chordEvents([
              [[48, 52, 55], 1],
              [[48, 52, 55], 1],
              [[48, 52, 55], 1],
              [[48, 52, 55], 1],
            ]),
            ...melodyEvents(
              [
                ['C3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
                ['C3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
              ],
              4,
            ),
            ...melodyEvents(
              [
                ['C3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
                ['C3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
              ],
              8,
            ),
          ],
        },
        { type: 'piano-diagram', title: 'Alberti bass on C: C – G – E – G', range: [48, 72], highlight: [48, 55], secondary: [52], labels: 'all', play: 'melody', caption: 'Fingers 5 – 1 – 3 – 1 (pinky on C).' },
        { type: 'listen-repeat', title: 'Echo the Alberti bass', instructions: 'Listen, then play it back: C – G – E – G.', surface: 'piano', preset: P, phrase: [48, 55, 52, 55], bpm: 84, range: [48, 72] },
        { type: 'listen-repeat', title: 'Alberti bass on F', instructions: 'Same shape, built on F: F – C – A – C.', surface: 'piano', preset: P, phrase: [53, 60, 57, 60], bpm: 84, range: [48, 72] },
        {
          type: 'audio',
          title: 'Play along: melody over Alberti bass',
          description: 'Right hand plays a simple melody; listen to how the left hand keeps time.',
          preset: P,
          bpm: 80,
          loop: true,
          metronome: true,
          countIn: 4,
          mode: 'practice',
          events: [
            ...melodyEvents([
              ['E4', 2],
              ['D4', 1],
              ['C4', 1],
              ['F4', 2],
              ['E4', 1],
              ['D4', 1],
            ]),
            ...melodyEvents(
              [
                ['C3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
                ['C3', 0.5],
                ['G3', 0.5],
                ['E3', 0.5],
                ['G3', 0.5],
                ['F3', 0.5],
                ['C4', 0.5],
                ['A3', 0.5],
                ['C4', 0.5],
                ['G3', 0.5],
                ['B3', 0.5],
                ['D4', 0.5],
                ['B3', 0.5],
              ],
              0,
            ),
          ],
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'What is the order of an Alberti bass?', options: ['Bottom–middle–top–middle', 'Bottom–top–middle–top', 'Top–middle–bottom', 'All together'], answer: 1, explanation: 'C–G–E–G: bottom, top, middle, top.' },
            { prompt: 'Which left-hand pattern plays all chord notes at once?', options: ['Block chords', 'Broken chords', 'Alberti bass', 'Arpeggio'], answer: 0, explanation: 'Block (or “solid”) chords sound together.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'pi-sevenths',
      title: 'Seventh chords & the ii–V–I',
      summary: 'Dm7 – G7 – Cmaj7 with full and shell voicings.',
      minutes: 14,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'Stack one more third on a triad to get a **seventh chord**. In C major the most important progression is **ii7 – V7 – Imaj7**: **Dm7 – G7 – Cmaj7**.',
            '**Shell voicings** use only the root plus the 3rd or 7th in the left hand — light, clear and the starting point of jazz piano: Dm7 = D + C, G7 = G + B, Cmaj7 = C + B.',
          ],
        },
        { type: 'piano-diagram', title: 'Dm7 = D F A C', range: [48, 84], highlight: [62, 65, 69, 72], labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'G7 = G B D F', range: [48, 84], highlight: [55, 59, 62, 65], labels: 'all', play: 'chord' },
        { type: 'piano-diagram', title: 'Cmaj7 = C E G B', range: [48, 84], highlight: [60, 64, 67, 71], labels: 'all', play: 'chord' },
        {
          type: 'audio',
          title: 'ii–V–I: left-hand shells + right-hand chords',
          preset: P,
          bpm: 76,
          loop: true,
          events: chordEvents([
            [[50, 60, 65, 69], 4, 'Dm7'],
            [[43, 59, 62, 65], 4, 'G7'],
            [[48, 59, 64, 67], 8, 'Cmaj7'],
          ]),
        },
        { type: 'play-chord', title: 'Play Dm7', surface: 'piano', preset: P, chord: 'Dm7', range: [55, 79] },
        { type: 'play-chord', title: 'Play G7', surface: 'piano', preset: P, chord: 'G7', range: [55, 79] },
        { type: 'play-chord', title: 'Play Cmaj7', surface: 'piano', preset: P, chord: 'Cmaj7', range: [55, 79] },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which chord is V7 in C major?', options: ['G7', 'Gmaj7', 'Gm7', 'D7'], answer: 0, explanation: 'Built on G using C-major notes: G B D F — a dominant 7th.' },
            { prompt: 'A shell voicing of Cmaj7 in the left hand is…', options: ['C + E', 'C + B', 'E + G', 'C + G'], answer: 1, explanation: 'Root + 7th: C and B.' },
            { prompt: 'What makes G7 a “dominant” 7th?', options: ['Minor 3rd + major 7th', 'Major 3rd + minor 7th', 'Minor 3rd + minor 7th', 'Major 3rd + major 7th'], answer: 1, explanation: 'G–B is a major 3rd, G–F a minor 7th.' },
          ],
        },
      ],
    }),
    lesson({
      id: 'pi-scale-fingering',
      title: 'Major scales with proper fingering',
      summary: 'Thumb-under technique for C and G major, right hand.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          paragraphs: [
            'To play more than five notes without jumping, pass the **thumb under** the hand. Right hand, C major ascending: **1 2 3**, thumb under to F, then **1 2 3 4 5**.',
            'G major uses the same fingering — the only black key is **F♯**, played with finger **4**. Keep the wrist level and let the thumb travel early, while finger 3 is still down.',
          ],
        },
        { type: 'video', title: 'Thumb-under in slow motion', description: 'Preparing the thumb under the palm and keeping the wrist still.', minutes: 4 },
        {
          type: 'follow-notes',
          title: 'C major, right hand (labels = fingers)',
          surface: 'piano',
          preset: P,
          range: [55, 79],
          targets: [
            { midi: 60, label: '1' },
            { midi: 62, label: '2' },
            { midi: 64, label: '3' },
            { midi: 65, label: '1' },
            { midi: 67, label: '2' },
            { midi: 69, label: '3' },
            { midi: 71, label: '4' },
            { midi: 72, label: '5' },
          ],
        },
        {
          type: 'follow-notes',
          title: 'G major, right hand (labels = fingers)',
          surface: 'piano',
          preset: P,
          range: [55, 79],
          targets: [
            { midi: 67, label: '1' },
            { midi: 69, label: '2' },
            { midi: 71, label: '3' },
            { midi: 72, label: '1' },
            { midi: 74, label: '2' },
            { midi: 76, label: '3' },
            { midi: 78, label: '4' },
            { midi: 79, label: '5' },
          ],
        },
        { type: 'callout', tone: 'tip', title: 'Practise with the metronome', text: 'Start at 60 BPM, one note per click, and only speed up when every note is even.', link: { to: '/practice?tab=metronome', label: 'Open the metronome' } },
        {
          type: 'quiz',
          questions: [
            { prompt: 'In C major (right hand, ascending), which finger plays F?', options: ['4', 'Thumb (1)', '3', '5'], answer: 1, explanation: 'After 1-2-3 on C-D-E, the thumb passes under to F.' },
            { prompt: 'Which black key is in G major?', options: ['B♭', 'F♯', 'C♯', 'E♭'], answer: 1, explanation: 'G major has one sharp: F♯.' },
            { prompt: 'Which finger plays F♯ in the G major right-hand fingering?', options: ['2', '3', '4', '5'], answer: 2, explanation: '1-2-3, thumb under, 1-2-3-4 (F♯) -5.' },
          ],
        },
      ],
    }),
  ],
});
