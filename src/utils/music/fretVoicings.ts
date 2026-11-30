import { mod } from './notes';

export interface FretVoicing {
  /** per string, lowest string first; null = muted, 0 = open */
  frets: (number | null)[];
  /** suggested fingering per string (1 = index … 4 = pinky), null for open/muted */
  fingers: (number | null)[];
  /** first fret shown in a diagram */
  baseFret: number;
  barre?: { fret: number; fromString: number; toString: number };
  score: number;
}

export interface VoicingOptions {
  /** tuning as MIDI numbers, lowest string first */
  tuning: number[];
  chordPcs: number[];
  rootPc: number;
  /** pitch class that should be the lowest sounding note (slash chords) */
  bassPc?: number;
  maxFret?: number;
  /** re-entrant tunings (ukulele) don't enforce the bass note */
  reentrant?: boolean;
  limit?: number;
}

const SPAN = 3; // max distance between lowest and highest fretted note

export function generateVoicings(opts: VoicingOptions): FretVoicing[] {
  const { tuning, chordPcs, rootPc, maxFret = 15, reentrant = false, limit = 6 } = opts;
  const bassPc = opts.bassPc ?? rootPc;
  const nStrings = tuning.length;
  const pcs = new Set(chordPcs.map((p) => mod(p, 12)));
  // The perfect fifth may be omitted from 4+ note chords on small instruments.
  const fifth = mod(rootPc + 7, 12);
  const required = [...pcs].filter((p) => !(p === fifth && pcs.size >= 4 && pcs.size > nStrings - 1) && !(p === fifth && pcs.size >= 5));
  const minPlayed = nStrings <= 4 ? Math.min(nStrings, Math.max(3, Math.min(pcs.size, nStrings))) : Math.max(3, Math.min(4, pcs.size));

  const results = new Map<string, FretVoicing>();

  for (let start = 0; start <= maxFret - SPAN; start++) {
    const lo = Math.max(1, start);
    const hi = start + SPAN;
    const options: (number | null)[][] = tuning.map((open) => {
      const o: (number | null)[] = [null];
      if (pcs.has(mod(open, 12))) o.push(0);
      for (let f = lo; f <= hi; f++) if (pcs.has(mod(open + f, 12))) o.push(f);
      return o;
    });

    const current: (number | null)[] = new Array(nStrings).fill(null);
    const walk = (s: number) => {
      if (s === nStrings) {
        evaluate(current.slice());
        return;
      }
      for (const f of options[s]) {
        // mutes only allowed as a contiguous block on the low strings
        if (f === null && s > 0 && current[s - 1] !== null) continue;
        current[s] = f;
        walk(s + 1);
      }
    };

    const evaluate = (frets: (number | null)[]) => {
      const played = frets.map((f, i) => (f === null ? null : tuning[i] + f));
      const sounding = played.filter((x): x is number => x !== null);
      if (sounding.length < minPlayed) return;
      const soundingPcs = new Set(sounding.map((m) => mod(m, 12)));
      if (!required.every((p) => soundingPcs.has(p))) return;
      if (!reentrant) {
        const lowest = Math.min(...sounding);
        if (mod(lowest, 12) !== bassPc) return;
      } else if (!soundingPcs.has(rootPc)) return;
      const fretted = frets.filter((f): f is number => f !== null && f > 0);
      if (fretted.length && Math.max(...fretted) - Math.min(...fretted) > SPAN) return;
      const fing = assignFingers(frets);
      if (!fing) return;
      const key = frets.map((f) => (f === null ? 'x' : f)).join('-');
      if (results.has(key)) return;
      const mutes = frets.filter((f) => f === null).length;
      const opens = frets.filter((f) => f === 0).length;
      const avgFret = fretted.length ? fretted.reduce((a, b) => a + b, 0) / fretted.length : 0;
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      const doubledRootBonus = sounding.filter((m) => mod(m, 12) === rootPc).length * 0.2;
      const score = avgFret * 0.9 + span * 0.8 + mutes * 1.1 - opens * 0.35 + (fing.barre ? 1.2 : 0) - doubledRootBonus;
      const minFretted = fretted.length ? Math.min(...fretted) : 1;
      const maxFretted = fretted.length ? Math.max(...fretted) : 1;
      const baseFret = maxFretted <= 4 ? 1 : minFretted;
      results.set(key, { frets, fingers: fing.fingers, barre: fing.barre, baseFret, score });
    };

    walk(0);
  }

  return [...results.values()].sort((a, b) => a.score - b.score).slice(0, limit);
}

/** Simple fingering heuristic with barre detection. Returns null if unplayable (>4 fingers). */
export function assignFingers(frets: (number | null)[]): { fingers: (number | null)[]; barre?: FretVoicing['barre'] } | null {
  const fingers: (number | null)[] = frets.map(() => null);
  const fretted = frets.map((f, i) => ({ f, i })).filter((x): x is { f: number; i: number } => x.f !== null && x.f > 0);
  if (!fretted.length) return { fingers };
  const minF = Math.min(...fretted.map((x) => x.f));
  const atMin = fretted.filter((x) => x.f === minF);
  let barre: FretVoicing['barre'];
  let remaining = fretted;
  let nextFinger = 1;
  if (atMin.length >= 2 && fretted.length > 4) {
    // barre: index finger across from the lowest barred string to the highest string
    const from = Math.min(...atMin.map((x) => x.i));
    const to = Math.max(...atMin.map((x) => x.i));
    // a barre cannot sit under a lower fret / open string in between
    const blocked = frets.slice(from, to + 1).some((f) => f !== null && f < minF);
    if (blocked) return null;
    barre = { fret: minF, fromString: from, toString: to };
    atMin.forEach((x) => (fingers[x.i] = 1));
    remaining = fretted.filter((x) => x.f !== minF);
    nextFinger = 2;
  }
  const ordered = [...remaining].sort((a, b) => a.f - b.f || a.i - b.i);
  for (const x of ordered) {
    if (nextFinger > 4) return null;
    fingers[x.i] = nextFinger++;
  }
  return { fingers, barre };
}
