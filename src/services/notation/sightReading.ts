import { scaleNotes } from '@/utils/music/scales';
import { LETTERS, nameToMidi, parseSpelled } from '@/utils/music/notes';
import { tr } from '@/i18n';

/**
 * Sight-reading drill generator: produces a *new, unseen* single-staff melody
 * as uncompressed MusicXML (so it renders with the normal notation renderer and
 * plays through the normal engine). Difficulty controls key, metre, range,
 * rhythm vocabulary and leap size. Deterministic for a given seed.
 */

export type SightLevel = 1 | 2 | 3;

export const SIGHT_LEVELS: { level: SightLevel; label: string; description: string }[] = [
  { level: 1, label: tr('Level 1 — five-finger C'), description: tr('C major, notes C–G, quarters and halves, steps only.') },
  { level: 2, label: tr('Level 2 — C, G, F major'), description: tr('One octave, 3/4 or 4/4, eighth-note pairs, skips of a third.') },
  { level: 3, label: tr('Level 3 — more keys & rhythms'), description: tr('Up to two sharps/flats, dotted rhythms, leaps up to a fifth, 8 bars.') },
];

interface LevelSpec {
  keys: string[];
  meters: [number, number][];
  bars: number;
  /** allowed scale-degree range relative to the tonic (0 = tonic) */
  lo: number;
  hi: number;
  /** allowed melodic moves in scale steps, with weights */
  moves: [number, number][];
  /** bar rhythms in quarter beats, by beats-per-bar */
  rhythms: Record<number, number[][]>;
  bpm: number;
}

const SPECS: Record<SightLevel, LevelSpec> = {
  1: {
    keys: ['C'],
    meters: [[4, 4]],
    bars: 4,
    lo: 0,
    hi: 4,
    moves: [[1, 5], [-1, 5], [0, 1]],
    rhythms: { 4: [[1, 1, 1, 1], [2, 2], [1, 1, 2], [2, 1, 1]] },
    bpm: 72,
  },
  2: {
    keys: ['C', 'G', 'F'],
    meters: [[4, 4], [3, 4]],
    bars: 4,
    lo: 0,
    hi: 7,
    moves: [[1, 5], [-1, 5], [2, 2], [-2, 2], [0, 1]],
    rhythms: {
      4: [[1, 1, 1, 1], [2, 2], [1, 1, 2], [1, 1, 0.5, 0.5, 1], [0.5, 0.5, 1, 2], [2, 1, 1]],
      3: [[1, 1, 1], [2, 1], [1, 0.5, 0.5, 1], [1, 2]],
    },
    bpm: 80,
  },
  3: {
    keys: ['C', 'G', 'D', 'F', 'Bb'],
    meters: [[4, 4], [3, 4]],
    bars: 8,
    lo: -2,
    hi: 7,
    moves: [[1, 5], [-1, 5], [2, 3], [-2, 3], [3, 1], [-3, 1], [4, 1], [-4, 1], [0, 1]],
    rhythms: {
      4: [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [1, 1.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 2], [2, 1, 0.5, 0.5], [1, 1, 2]],
      3: [[1, 1, 1], [1.5, 0.5, 1], [2, 1], [0.5, 0.5, 1, 1]],
    },
    bpm: 84,
  },
};

const FINAL: Record<number, number[]> = { 4: [4], 3: [3] };
const TYPE: Record<number, { type: string; dot?: boolean }> = {
  0.5: { type: 'eighth' },
  1: { type: 'quarter' },
  1.5: { type: 'quarter', dot: true },
  2: { type: 'half' },
  3: { type: 'half', dot: true },
  4: { type: 'whole' },
};
const FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, F: -1, Bb: -2 };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, arr: T[]) => arr[Math.floor(r() * arr.length)];
function weighted(r: () => number, items: [number, number][]) {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[0][0];
}

export interface SightNote {
  midi: number;
  step: string;
  alter: number;
  octave: number;
  beats: number;
}

export interface SightPiece {
  title: string;
  key: string;
  timeSig: [number, number];
  bpm: number;
  bars: SightNote[][];
  xml: string;
}

/** Pitch for a scale degree relative to the tonic in octave 4 (spelled correctly). */
function degreePitch(key: string, degree: number): Omit<SightNote, 'beats'> {
  const scale = scaleNotes(key, 'major');
  const idx = ((degree % 7) + 7) % 7;
  const name = scale[idx];
  const sp = parseSpelled(name)!;
  const tonicLetter = LETTERS.indexOf(parseSpelled(key)!.letter);
  const octave = 4 + Math.floor((tonicLetter + degree) / 7);
  return { midi: nameToMidi(`${name}${octave}`), step: sp.letter, alter: sp.acc, octave };
}

export function generateSightReading(level: SightLevel, seed: number): SightPiece {
  const spec = SPECS[level];
  const r = rng(seed * 7919 + level);
  const key = pick(r, spec.keys);
  const timeSig = pick(r, spec.meters);
  const beatsPerBar = timeSig[0];
  const bars: SightNote[][] = [];
  let degree = 0;
  for (let b = 0; b < spec.bars; b++) {
    const last = b === spec.bars - 1;
    const rhythm = last ? FINAL[beatsPerBar] : pick(r, spec.rhythms[beatsPerBar]);
    const bar: SightNote[] = [];
    rhythm.forEach((beats, i) => {
      if (b === 0 && i === 0) degree = 0; // start on the tonic
      else if (last && i === rhythm.length - 1) degree = degree > 3 && spec.hi >= 7 ? 7 : 0; // end on the tonic (nearest octave)
      else {
        // pick a move that stays in range; approach the end gently
        for (let tries = 0; tries < 12; tries++) {
          const next = degree + weighted(r, spec.moves);
          if (next >= spec.lo && next <= spec.hi) {
            degree = next;
            break;
          }
        }
      }
      bar.push({ ...degreePitch(key, degree), beats });
    });
    bars.push(bar);
  }
  const title = tr('Sight-reading · L{level} · {key} major · #{seed}', { level, key: key.replace('b', '♭'), seed: seed % 10000 });
  return { title, key, timeSig, bpm: spec.bpm, bars, xml: toMusicXml(title, key, timeSig, spec.bpm, bars) };
}

function toMusicXml(title: string, key: string, timeSig: [number, number], bpm: number, bars: SightNote[][]): string {
  const DIV = 2; // divisions per quarter (eighth = 1)
  const measures = bars
    .map((bar, i) => {
      const attrs =
        i === 0
          ? `<attributes><divisions>${DIV}</divisions><key><fifths>${FIFTHS[key] ?? 0}</fifths></key><time><beats>${timeSig[0]}</beats><beat-type>${timeSig[1]}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>` +
            `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`
          : '';
      // beam consecutive eighths in pairs
      let eighthRun = 0;
      const notes = bar
        .map((n, j) => {
          const t = TYPE[n.beats];
          let beam = '';
          if (n.beats === 0.5) {
            const nextIsEighth = bar[j + 1]?.beats === 0.5;
            if (eighthRun % 2 === 0 && nextIsEighth) beam = '<beam number="1">begin</beam>';
            else if (eighthRun % 2 === 1) beam = '<beam number="1">end</beam>';
            eighthRun++;
          } else eighthRun = 0;
          return `<note><pitch><step>${n.step}</step>${n.alter ? `<alter>${n.alter}</alter>` : ''}<octave>${n.octave}</octave></pitch><duration>${n.beats * DIV}</duration><voice>1</voice><type>${t.type}</type>${t.dot ? '<dot/>' : ''}${beam}</note>`;
        })
        .join('');
      const end = i === bars.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : '';
      return `<measure number="${i + 1}">${attrs}${notes}${end}</measure>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
<work><work-title>${title.replace(/&/g, '&amp;')}</work-title></work>
<identification><creator type="composer">MUSORA generator</creator><rights>Generated exercise</rights></identification>
<part-list><score-part id="P1"><part-name>Melody</part-name><midi-instrument id="P1-I1"><midi-program>1</midi-program></midi-instrument></score-part></part-list>
<part id="P1">
${measures}
</part>
</score-partwise>`;
}
