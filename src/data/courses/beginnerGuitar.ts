import { course, lesson, type Course } from './types';
import { fretChordMidi, melodyEvents, notes, strumEvents } from './shapes';

/*
 * Beginner Guitar — original sample course content written for MUSORA.
 * Standard tuning (low → high): E2 A2 D3 G3 B3 E4 = MIDI 40 45 50 55 59 64.
 * String indices in this file: 0 = low E (6th string) … 5 = high e (1st string).
 */

const P = 'nylon-guitar' as const;

export const beginnerGuitar: Course = course({
  id: 'guitar-beginner',
  title: 'Beginner Guitar',
  instrument: 'guitar',
  level: 'Beginner',
  summary: 'From holding the guitar to strumming your first four-chord song.',
  description:
    'A step-by-step start on acoustic or electric guitar. You will learn the parts of the instrument, tune up, fret clean notes, play five essential open chords (Em, Am, C, G, D), strum in time with a metronome, read tablature and put everything together in a real chord progression. Every exercise listens to what you play on the on-screen fretboard and checks it.',
  prerequisites: ['Access to a guitar (any size, acoustic or electric) — or use the on-screen fretboard', 'No prior music knowledge needed'],
  tags: ['open chords', 'strumming', 'tablature', 'tuning'],
  units: [
    { title: 'Tuning, clean notes and first chords', lessons: 4 },
    { title: 'Rhythm, chord changes and a first song', lessons: 4 },
  ],
  sample: true,
  lessons: [
    lesson({
      id: 'parts-and-tuning',
      title: 'Parts of the guitar & tuning',
      summary: 'Know your instrument, name the six strings and get in tune.',
      minutes: 10,
      blocks: [
        { type: 'video', title: 'Meet your guitar', description: 'A walk around the instrument: headstock, neck, body and how the strings are numbered.', minutes: 4 },
        {
          type: 'text',
          title: 'A quick tour',
          paragraphs: [
            'Every guitar — acoustic or electric — has the same basic layout. The **headstock** holds the **tuning pegs**, which tighten or loosen each string. The strings pass over the **nut**, run along the **neck**, and are anchored at the **bridge** on the body.',
            'The neck is divided by thin metal **frets**. Pressing a string just behind a fret shortens the vibrating length and raises the pitch by one half step per fret.',
          ],
        },
        {
          type: 'list',
          title: 'Parts to know',
          items: [
            '**Headstock & tuning pegs** — turn a peg to raise or lower a string’s pitch.',
            '**Nut** — the slotted bar where the strings leave the headstock. Open strings vibrate from here.',
            '**Frets & fretboard** — the metal wires and the wood you press against.',
            '**Body & sound hole / pickups** — where the sound is made louder.',
            '**Bridge & saddle** — where the strings end on the body.',
          ],
        },
        {
          type: 'fretboard-diagram',
          title: 'The six open strings',
          instrument: 'guitar',
          frets: 5,
          marks: [
            { string: 0, fret: 0, label: 'E', tone: 'root' },
            { string: 1, fret: 0, label: 'A', tone: 'amber' },
            { string: 2, fret: 0, label: 'D', tone: 'amber' },
            { string: 3, fret: 0, label: 'G', tone: 'amber' },
            { string: 4, fret: 0, label: 'B', tone: 'amber' },
            { string: 5, fret: 0, label: 'E', tone: 'root' },
          ],
          noteLabels: 'marked',
          caption: 'Drawn like tablature: the thinnest, highest string (1st) is on top; the thickest, lowest string (6th) is at the bottom.',
        },
        {
          type: 'text',
          paragraphs: [
            'From thickest to thinnest the strings are **E A D G B E**. A popular memory aid is “**E**ddie **A**te **D**ynamite, **G**ood **B**ye **E**ddie”. Strings are numbered from the thinnest (1st, high E) to the thickest (6th, low E).',
          ],
        },
        { type: 'audio', title: 'Open strings, low to high', description: 'This is the sound of a guitar in standard tuning.', preset: P, bpm: 72, events: melodyEvents([['E2', 1], ['A2', 1], ['D3', 1], ['G3', 1], ['B3', 1], ['E4', 2]]) },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Tune every time you play',
          text: 'Strings drift out of tune with temperature and playing. Use the MUSORA tuner with your microphone: pluck one string, turn its peg slowly until the needle centres, then move to the next string.',
          link: { to: '/tuner', label: 'Open the tuner' },
        },
        {
          type: 'fretboard-diagram',
          title: 'No tuner? Tune the strings to each other',
          instrument: 'guitar',
          frets: 5,
          marks: [
            { string: 0, fret: 5, label: 'A', tone: 'blue' },
            { string: 1, fret: 0, label: 'A', tone: 'green' },
            { string: 1, fret: 5, label: 'D', tone: 'blue' },
            { string: 2, fret: 0, label: 'D', tone: 'green' },
            { string: 2, fret: 5, label: 'G', tone: 'blue' },
            { string: 3, fret: 0, label: 'G', tone: 'green' },
            { string: 3, fret: 4, label: 'B', tone: 'blue' },
            { string: 4, fret: 0, label: 'B', tone: 'green' },
            { string: 4, fret: 5, label: 'E', tone: 'blue' },
            { string: 5, fret: 0, label: 'E', tone: 'green' },
          ],
          caption: 'Relative tuning: the blue note should sound identical to the green open string above it. Note the exception — the G string uses the 4th fret.',
        },
        {
          type: 'listen-repeat',
          title: 'Echo the open strings',
          instructions: 'Listen, then tap the same open strings in the same order on the fretboard (the column on the left is the open strings).',
          surface: 'guitar',
          preset: P,
          phrase: notes('E2 A2 D3 G3'),
          bpm: 80,
          frets: 5,
        },
        {
          type: 'follow-notes',
          title: 'Name and play every string',
          instructions: 'Play each highlighted open string, from the thickest to the thinnest.',
          surface: 'guitar',
          preset: P,
          frets: 5,
          targets: [
            { midi: 40, string: 0, fret: 0, label: 'E' },
            { midi: 45, string: 1, fret: 0, label: 'A' },
            { midi: 50, string: 2, fret: 0, label: 'D' },
            { midi: 55, string: 3, fret: 0, label: 'G' },
            { midi: 59, string: 4, fret: 0, label: 'B' },
            { midi: 64, string: 5, fret: 0, label: 'E' },
          ],
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'What are the open strings in standard tuning, from thickest to thinnest?', options: ['E A D G B E', 'E B G D A E', 'G C E A', 'E A D G C F'], answer: 0, explanation: 'Low to high: E A D G B E. “Eddie Ate Dynamite, Good Bye Eddie.”' },
            { prompt: 'Which string is called the 1st string?', options: ['The thickest low E', 'The thinnest high E', 'The A string', 'The G string'], answer: 1, explanation: 'Strings are numbered from the thinnest (1st, high E) to the thickest (6th, low E).' },
            { prompt: 'What does each fret do to the pitch?', options: ['Raises it a whole step', 'Raises it a half step', 'Lowers it a half step', 'Changes the volume'], answer: 1, explanation: 'Each fret shortens the string and raises the pitch by one half step (one semitone).' },
            { prompt: 'In relative tuning, which string is the exception?', options: ['Low E uses the 7th fret', 'The G string uses the 4th fret', 'The B string uses the 6th fret', 'There is no exception'], answer: 1, explanation: 'Play the G string at the 4th fret to match the open B string; all other pairs use the 5th fret.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'fretting-basics',
      title: 'Fretting notes & finger numbers',
      summary: 'Press strings cleanly and learn the finger numbering used in every chord chart.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          title: 'Clean notes start with good placement',
          paragraphs: [
            'Rest your thumb behind the neck, roughly behind your middle finger. Press with the **tip** of the finger, just **behind** the fret wire — not on top of it, and not in the middle of the space.',
            'Fretting-hand fingers are numbered **1 = index, 2 = middle, 3 = ring, 4 = pinky**. Chord diagrams and tab use these numbers, so it pays to learn them now.',
          ],
        },
        { type: 'callout', tone: 'tip', title: 'Buzzing?', text: 'A buzz usually means the finger is too far from the fret or not pressing firmly enough. Slide it closer to the fret wire before pressing harder.' },
        {
          type: 'fretboard-diagram',
          title: 'First notes on the B and high E strings',
          instrument: 'guitar',
          frets: 4,
          marks: [
            { string: 4, fret: 0, label: 'B', tone: 'green' },
            { string: 4, fret: 1, label: 'C', tone: 'amber' },
            { string: 4, fret: 3, label: 'D', tone: 'amber' },
            { string: 5, fret: 0, label: 'E', tone: 'green' },
            { string: 5, fret: 1, label: 'F', tone: 'amber' },
            { string: 5, fret: 3, label: 'G', tone: 'amber' },
          ],
          caption: 'Use finger 1 for the 1st fret and finger 3 for the 3rd fret.',
        },
        {
          type: 'tab',
          title: 'Warm-up: B C D E F G',
          instrument: 'guitar',
          bpm: 72,
          notes: [
            { string: 4, fret: 0, beat: 0, beats: 1 },
            { string: 4, fret: 1, beat: 1, beats: 1 },
            { string: 4, fret: 3, beat: 2, beats: 1 },
            { string: 5, fret: 0, beat: 3, beats: 1 },
            { string: 5, fret: 1, beat: 4, beats: 1 },
            { string: 5, fret: 3, beat: 5, beats: 2 },
          ],
          caption: 'Press play to hear the tab. You will learn to read tab properly in lesson 7.',
        },
        {
          type: 'follow-notes',
          title: 'Play the warm-up',
          instructions: 'Play each highlighted note. The label shows which finger to use (0 = open).',
          surface: 'guitar',
          preset: P,
          frets: 5,
          targets: [
            { midi: 59, string: 4, fret: 0, label: '0' },
            { midi: 60, string: 4, fret: 1, label: '1' },
            { midi: 62, string: 4, fret: 3, label: '3' },
            { midi: 64, string: 5, fret: 0, label: '0' },
            { midi: 65, string: 5, fret: 1, label: '1' },
            { midi: 67, string: 5, fret: 3, label: '3' },
            { midi: 65, string: 5, fret: 1, label: '1' },
            { midi: 64, string: 5, fret: 0, label: '0' },
          ],
        },
        { type: 'listen-repeat', title: 'Echo: up and back', instructions: 'Listen, then play the same five notes on the high E string.', surface: 'guitar', preset: P, phrase: notes('E4 F4 G4 F4 E4'), bpm: 84, frets: 5 },
        { type: 'listen-repeat', title: 'Echo: across two strings', surface: 'guitar', preset: P, phrase: notes('C4 D4 E4 C4'), bpm: 84, frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which finger is number 3?', options: ['Index', 'Middle', 'Ring', 'Pinky'], answer: 2, explanation: '1 index, 2 middle, 3 ring, 4 pinky.' },
            { prompt: 'Where should your fingertip press the string?', options: ['Directly on the fret wire', 'Just behind the fret wire', 'Exactly in the middle between two frets', 'Anywhere — it does not matter'], answer: 1, explanation: 'Just behind the fret gives the cleanest note with the least pressure.' },
            { prompt: 'What note is the 1st fret of the high E string?', options: ['F', 'F♯', 'E♭', 'G'], answer: 0, explanation: 'E and F are a half step apart, so one fret above E is F.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'first-chords-em-am',
      title: 'Your first chords: Em and Am',
      summary: 'Read chord diagrams and play two of the easiest, most useful chords.',
      minutes: 14,
      blocks: [
        { type: 'video', title: 'Forming Em and Am', description: 'Close-up of finger placement for E minor and A minor, and how to check each string rings.', minutes: 5 },
        {
          type: 'text',
          title: 'Reading a chord diagram',
          paragraphs: [
            'A chord diagram is a picture of the neck standing upright. **Vertical lines are strings** (low E on the left, high E on the right) and **horizontal lines are frets**. The thick bar on top is the nut.',
            'Dots show where to press, with the **finger number** inside. **○** above a string means play it open; **×** means do not play it.',
          ],
        },
        { type: 'chord-diagram', instrument: 'guitar', chords: ['Em', 'Am'], playable: true, caption: 'Tap a diagram to hear the chord strummed.' },
        {
          type: 'list',
          title: 'Checklist for a clean chord',
          ordered: true,
          items: ['Place the fingers one at a time, on their tips.', 'Strum only the strings that are not marked ×.', 'Pick each string slowly, one by one, and adjust any finger that mutes a neighbour.', 'Strum again — then lift and re-place the shape five times.'],
        },
        { type: 'callout', tone: 'tip', title: 'A handy shortcut', text: 'Many players finger Em with fingers 2 and 3. Then Am is the same two fingers moved over by one string, plus finger 1 on the 1st fret of the B string.' },
        {
          type: 'audio',
          title: 'Em to Am, one strum per beat',
          preset: P,
          bpm: 70,
          metronome: true,
          countIn: 4,
          events: strumEvents([{ symbol: 'Em', bars: 1 }, { symbol: 'Am', bars: 1 }], 'D D D D', 1),
        },
        { type: 'play-chord', title: 'Play E minor', instructions: 'Tap the frets for each string to build Em, then press Check. Tap a string’s open column for an open string; tap the same spot again to mute it.', surface: 'guitar', preset: P, chord: 'Em', frets: 5 },
        { type: 'play-chord', title: 'Play A minor', surface: 'guitar', preset: P, chord: 'Am', frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'On a chord diagram, what does × above a string mean?', options: ['Play it open', 'Do not play it', 'Press the 1st fret', 'Play it louder'], answer: 1, explanation: '× = muted or not played; ○ = open.' },
            { prompt: 'Which strings do you strum for Am?', options: ['All six', 'The top five (A to high E)', 'Only the top four', 'Only the low E'], answer: 1, explanation: 'Am starts from the open A string; the low E is marked ×.' },
            { prompt: 'Em contains the notes…', options: ['E G B', 'E G♯ B', 'A C E', 'E A B'], answer: 0, explanation: 'E minor is E (root), G (minor 3rd) and B (5th).' },
          ],
        },
      ],
    }),

    lesson({
      id: 'chords-c-g-d',
      title: 'Major chords: C, G and D',
      summary: 'Add three major chords and learn which strings to skip.',
      minutes: 16,
      blocks: [
        { type: 'chord-diagram', instrument: 'guitar', chords: ['C', 'G', 'D'], playable: true },
        {
          type: 'text',
          paragraphs: [
            '**C major** uses three fingers in a diagonal line; skip the low E string. **G major** uses all six strings — this fingering (2-1-3) is the one most beginners learn first; later you may prefer a 3-2-4 version. **D major** only uses the top four strings, so start your strum on the open D string.',
            'Major chords sound bright and settled. Play Em, then G, and listen to the difference in mood: the two shapes share two notes (G and B) but have different roots.',
          ],
        },
        { type: 'audio', title: 'C, G and D strummed', preset: P, bpm: 72, metronome: true, countIn: 4, events: strumEvents([{ symbol: 'C', bars: 1 }, { symbol: 'G', bars: 1 }, { symbol: 'D', bars: 1 }], 'D D D D', 1) },
        { type: 'callout', tone: 'warning', title: 'Watch the muted strings', text: 'If the low E rings in C or D the chord sounds muddy. Aim your strum or lightly touch the string with the tip of your fretting thumb.' },
        { type: 'play-chord', title: 'Play C major', surface: 'guitar', preset: P, chord: 'C', frets: 5 },
        { type: 'play-chord', title: 'Play G major', surface: 'guitar', preset: P, chord: 'G', frets: 5 },
        { type: 'play-chord', title: 'Play D major', surface: 'guitar', preset: P, chord: 'D', frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'How many strings do you strum for D major?', options: ['6', '5', '4', '3'], answer: 2, explanation: 'D major uses the open D string and the three strings above it.' },
            { prompt: 'Which string is muted in the open C chord?', options: ['High E', 'B', 'Low E', 'G'], answer: 2, explanation: 'C starts from the 3rd fret of the A string; the low E is not played.' },
            { prompt: 'Which notes make up G major?', options: ['G B D', 'G B♭ D', 'G C E', 'D F♯ A'], answer: 0, explanation: 'G major = G, B, D.' },
            { prompt: 'What do Em and G have in common?', options: ['Nothing', 'Two notes: G and B', 'The same root', 'They are both minor'], answer: 1, explanation: 'Em = E G B and G = G B D share G and B.', listen: fretChordMidi('Em', 'guitar') },
          ],
        },
      ],
    }),

    lesson({
      id: 'strumming-patterns',
      title: 'Strumming patterns in time',
      summary: 'Lock in with the metronome using three essential patterns.',
      minutes: 15,
      blocks: [
        { type: 'video', title: 'Strumming hand technique', description: 'Wrist motion, pick grip and keeping a constant down-up pendulum.', minutes: 5 },
        {
          type: 'text',
          title: 'Down on the beat, up on the “and”',
          paragraphs: [
            'Count “**1 & 2 & 3 & 4 &**”. Your strumming hand moves **down on the numbers** and **up on the “&”s** — all the time, like a pendulum. A pattern just decides which of those movements actually hit the strings.',
            'In the patterns below **D** = down strum, **U** = up strum and **–** = the hand still moves but misses the strings.',
          ],
        },
        {
          type: 'audio',
          title: 'Pattern 1: four down strums',
          description: 'One down strum on every beat. The highlighted step follows the audio.',
          preset: P,
          bpm: 72,
          metronome: true,
          countIn: 4,
          loop: true,
          events: strumEvents([{ symbol: 'G', bars: 2 }], 'D-D-D-D-', 0.5),
          pattern: { labels: ['D', '–', 'D', '–', 'D', '–', 'D', '–'], stepBeats: 0.5 },
        },
        { type: 'callout', tone: 'tip', title: 'Keep the pendulum going', text: 'Even when a step is “–”, move your hand. That is what keeps the up-strums landing exactly on the “&”.' },
        {
          type: 'audio',
          title: 'Pattern 2: straight eighths (play along)',
          description: 'Down-up on every beat. Start slowly and stay relaxed.',
          preset: P,
          bpm: 66,
          metronome: true,
          countIn: 4,
          loop: true,
          mode: 'practice',
          events: strumEvents([{ symbol: 'C', bars: 2 }], 'DUDUDUDU', 0.5),
          pattern: { labels: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'], stepBeats: 0.5 },
        },
        {
          type: 'audio',
          title: 'Pattern 3: the folk strum (play along)',
          description: 'D – D U – U D U. The missed strum on beat 3 gives it its bounce.',
          preset: P,
          bpm: 72,
          metronome: true,
          countIn: 4,
          loop: true,
          mode: 'practice',
          events: strumEvents([{ symbol: 'G', bars: 1 }, { symbol: 'C', bars: 1 }], 'D-DU-UDU', 0.5),
          pattern: { labels: ['D', '–', 'D', 'U', '–', 'U', 'D', 'U'], stepBeats: 0.5 },
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'In 4/4 counted “1 & 2 & 3 & 4 &”, up-strums fall on…', options: ['The numbers', 'The “&”s', 'Only beat 1', 'Anywhere'], answer: 1, explanation: 'Down on the numbers, up on the “&”s.' },
            { prompt: 'What does a “–” step mean in a pattern?', options: ['Stop moving', 'Keep moving but miss the strings', 'Strum twice', 'Mute the strings'], answer: 1, explanation: 'The hand keeps its down-up motion so the timing stays steady.' },
            { prompt: 'In the folk strum D – D U – U D U, which beat has no strum at all?', options: ['Beat 1', 'Beat 2', 'Beat 3', 'Beat 4'], answer: 2, explanation: 'Steps: 1 (D), & (–), 2 (D), & (U), 3 (–), & (U), 4 (D), & (U). Beat 3 is skipped.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'chord-changes',
      title: 'Smooth chord changes',
      summary: 'Use anchor fingers and the one-minute drill to change chords in time.',
      minutes: 15,
      blocks: [
        {
          type: 'text',
          title: 'Change before you need to',
          paragraphs: [
            'The secret to smooth changes is not speed — it is **economy**. Look for fingers that can stay put (anchors) or slide along a string (guides), and move all the other fingers together as one shape.',
            '**C → Am** is the classic example: fingers 1 and 2 stay exactly where they are, and only finger 3 moves from the A string to the G string.',
          ],
        },
        { type: 'chord-diagram', instrument: 'guitar', chords: ['C', 'Am'], playable: true, caption: 'Fingers 1 and 2 do not move between C and Am.' },
        {
          type: 'list',
          title: 'The one-minute change drill',
          ordered: true,
          items: ['Pick two chords (e.g. G and D).', 'Set a one-minute timer and switch back and forth, strumming once per chord.', 'Count how many changes you made and write it down.', 'Repeat daily — the number climbs fast.'],
        },
        { type: 'audio', title: 'Slow change loop: Em – C – G – D', description: 'Two bars per chord at 60 BPM. Play along and change on beat 1.', preset: P, bpm: 60, metronome: true, countIn: 4, loop: true, mode: 'practice', events: strumEvents([{ symbol: 'Em', bars: 2 }, { symbol: 'C', bars: 2 }, { symbol: 'G', bars: 2 }, { symbol: 'D', bars: 2 }], 'D D D D', 1) },
        { type: 'audio', title: 'Anchor drill: C – Am', preset: P, bpm: 66, metronome: true, countIn: 4, loop: true, mode: 'practice', events: strumEvents([{ symbol: 'C', bars: 1 }, { symbol: 'Am', bars: 1 }], 'D D D D', 1) },
        { type: 'play-chord', title: 'Change to G', instructions: 'Build G as quickly as you can — try the Challenge tab for a timed run.', surface: 'guitar', preset: P, chord: 'G', frets: 5 },
        { type: 'play-chord', title: 'Change to C', surface: 'guitar', preset: P, chord: 'C', frets: 5 },
        {
          type: 'quiz',
          questions: [
            { prompt: 'Which fingers stay in place between C and Am?', options: ['1 and 2', '2 and 3', '1 and 3', 'None'], answer: 0, explanation: 'Only finger 3 moves (from the A string 3rd fret to the G string 2nd fret).' },
            { prompt: 'What is the main goal of the one-minute drill?', options: ['Play louder', 'Increase the number of clean changes over time', 'Learn new chords', 'Tune the guitar'], answer: 1, explanation: 'Counting changes per minute gives you a measurable target that improves quickly.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'reading-tab',
      title: 'Reading guitar tab',
      summary: 'Decode tablature and play a short original riff.',
      minutes: 12,
      blocks: [
        {
          type: 'text',
          title: 'Six lines, six strings',
          paragraphs: [
            'Tablature (“tab”) shows **where** to play, not which note name. Each of the six lines is a string — the **top line is the thin high e**, the bottom line is the thick low E. A number on a line is the **fret** to press; **0** means the open string.',
            'Read left to right. Numbers stacked vertically are played together. Plain tab does not show rhythm exactly, so always listen to the recording or count along.',
          ],
        },
        {
          type: 'tab',
          title: 'Original riff: “First Steps”',
          instrument: 'guitar',
          bpm: 84,
          notes: [
            { string: 0, fret: 0, beat: 0, beats: 1 },
            { string: 0, fret: 3, beat: 1, beats: 1 },
            { string: 1, fret: 0, beat: 2, beats: 1 },
            { string: 1, fret: 2, beat: 3, beats: 1 },
            { string: 2, fret: 0, beat: 4, beats: 1 },
            { string: 2, fret: 2, beat: 5, beats: 1 },
            { string: 1, fret: 2, beat: 6, beats: 1 },
            { string: 0, fret: 3, beat: 7, beats: 1 },
          ],
          caption: 'Sample riff composed for this course (E minor pentatonic, low strings).',
        },
        { type: 'callout', tone: 'info', text: 'The tab above starts on the bottom line (low E, open), then the 3rd fret of the same string, then moves up to the A string.' },
        { type: 'listen-repeat', title: 'Echo the first half', instructions: 'Listen, then play the first four notes of the riff.', surface: 'guitar', preset: P, phrase: notes('E2 G2 A2 B2'), bpm: 84, frets: 5 },
        {
          type: 'follow-notes',
          title: 'Play the whole riff from the tab',
          surface: 'guitar',
          preset: P,
          frets: 5,
          targets: [
            { midi: 40, string: 0, fret: 0 },
            { midi: 43, string: 0, fret: 3 },
            { midi: 45, string: 1, fret: 0 },
            { midi: 47, string: 1, fret: 2 },
            { midi: 50, string: 2, fret: 0 },
            { midi: 52, string: 2, fret: 2 },
            { midi: 47, string: 1, fret: 2 },
            { midi: 43, string: 0, fret: 3 },
          ],
        },
        {
          type: 'quiz',
          questions: [
            { prompt: 'In guitar tab, the top line represents…', options: ['The low E string', 'The high e string', 'The A string', 'The beat'], answer: 1, explanation: 'Tab is drawn with the highest-pitched string on top.' },
            { prompt: 'A “0” on a tab line means…', options: ['Rest', 'Play the string open', 'Mute the string', 'Play fret 10'], answer: 1, explanation: '0 = open string.' },
            { prompt: 'A “2” on the second line from the bottom means…', options: ['A string, 2nd fret', 'Low E, 2nd fret', 'D string, 2nd fret', 'Two strums'], answer: 0, explanation: 'Lines from the bottom: E, A, D, G, B, e. Second from the bottom is A.' },
            { prompt: 'What does plain tab usually NOT show precisely?', options: ['Which string', 'Which fret', 'Rhythm', 'Order of notes'], answer: 2, explanation: 'Tab shows position; listen or use notation for exact rhythm.' },
          ],
        },
      ],
    }),

    lesson({
      id: 'first-song-progression',
      title: 'Your first song progression',
      summary: 'Play G – D – Em – C with the folk strum: the progression behind countless songs.',
      minutes: 18,
      blocks: [
        { type: 'video', title: 'Play-along walkthrough', description: 'Slow and full-tempo play-along of the progression with strumming tips.', minutes: 6 },
        {
          type: 'text',
          title: 'Four chords, endless songs',
          paragraphs: [
            '**G – D – Em – C** is the I – V – vi – IV progression in the key of G. Thousands of pop, rock and folk songs use exactly this loop, so once it feels comfortable you can strum along to a huge amount of music.',
            'Play one bar of each chord. Use the folk strum from lesson 5, or simple down strums if the changes still feel rushed.',
          ],
        },
        { type: 'chord-diagram', instrument: 'guitar', chords: ['G', 'D', 'Em', 'C'], playable: true },
        { type: 'text', title: 'Chord chart', paragraphs: ['`| G    | D    | Em   | C    |` ×4'] },
        { type: 'audio', title: 'Listen: the full loop', preset: P, bpm: 84, metronome: true, countIn: 4, events: strumEvents([{ symbol: 'G', bars: 1 }, { symbol: 'D', bars: 1 }, { symbol: 'Em', bars: 1 }, { symbol: 'C', bars: 1 }], 'D-DU-UDU', 0.5), pattern: { labels: ['D', '–', 'D', 'U', '–', 'U', 'D', 'U'], stepBeats: 0.5 } },
        { type: 'audio', title: 'Play along (slow, looping)', preset: P, bpm: 66, metronome: true, countIn: 4, loop: true, mode: 'practice', events: strumEvents([{ symbol: 'G', bars: 1 }, { symbol: 'D', bars: 1 }, { symbol: 'Em', bars: 1 }, { symbol: 'C', bars: 1 }], 'D D D D', 1) },
        { type: 'play-chord', title: 'Play D', surface: 'guitar', preset: P, chord: 'D', frets: 5 },
        { type: 'play-chord', title: 'Play Em', surface: 'guitar', preset: P, chord: 'Em', frets: 5 },
        {
          type: 'quiz',
          title: 'Course check',
          questions: [
            { prompt: 'In the key of G, which chord is vi?', options: ['C', 'D', 'Em', 'Am'], answer: 2, explanation: 'G major scale: G A B C D E F♯. The 6th degree is E, and the vi chord is E minor.' },
            { prompt: 'Which chord in this progression uses only four strings?', options: ['G', 'D', 'Em', 'C'], answer: 1, explanation: 'D starts from the open D string.' },
            { prompt: 'Which two chords share fingers 1 and 2 in the same place?', options: ['G and D', 'C and Am', 'Em and D', 'G and C'], answer: 1, explanation: 'C → Am: only finger 3 moves.' },
            { prompt: 'In the folk strum, which counts are up-strums?', options: ['2&, 3&, 4&', '1, 2, 3, 4', 'Only 4&', '1& and 3&'], answer: 0, explanation: 'D – D U – U D U → ups on the “&” of 2, 3 and 4.' },
            { prompt: 'Before playing, you should always…', options: ['Change the strings', 'Tune the guitar', 'Play as fast as possible', 'Skip the warm-up'], answer: 1, explanation: 'A quick tune-up makes every chord sound right.' },
          ],
        },
      ],
    }),
  ],
});
