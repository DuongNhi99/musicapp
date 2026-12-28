import { child, descendants, kids, num, parseXml, path, text, type XmlEl } from './xml';
import { expandRepeats, hasRepeats, type MeasureFlow } from './repeats';
import type { ChordSymbol, MeasureInfo, PartInfo, PlaybackNote, PlaybackScore, StaffInfo, TabPosition, TempoEvent } from './types';
import { tr } from '@/i18n';

/**
 * MusicXML (uncompressed, score-partwise) → PlaybackScore.
 *
 * Handles: divisions (incl. changes), duration, chord, rest, backup/forward,
 * ties (merged into one sounding note), multiple parts & staves, voices,
 * time & key signatures, <sound tempo>, metronome marks, dynamics → velocity,
 * <transpose>, grace notes (played as short ornaments before the beat), chord
 * symbols (<harmony>), TAB string/fret and staff tunings. Repeat barlines and
 * first/second endings are unrolled into performance order (see repeats.ts);
 * D.C./D.S./Coda/Fine navigation (from <sound> attributes, segno/coda signs or
 * the usual text markings) is followed as well.
 */

export class MusicXmlError extends Error {}

const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DYNAMIC_VEL: Record<string, number> = { ppp: 0.25, pp: 0.33, p: 0.43, mp: 0.55, mf: 0.66, f: 0.78, ff: 0.88, fff: 0.95, sf: 0.85, sfz: 0.88, fp: 0.75 };
const BEAT_UNIT: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };
const EPS = 1e-6;
const round = (x: number) => Math.round(x * 1e6) / 1e6;

interface RawNote {
  measure: number;
  /** offset within measure in quarter beats */
  offset: number;
  dur: number;
  midi: number;
  velocity: number;
  staff: number;
  voice: string;
  tieStart: boolean;
  tieStop: boolean;
  tab?: TabPosition;
}

interface PartMeasureData {
  observed: number;
  implicit: boolean;
  number: string;
  timeSig?: [number, number];
  fifths?: number;
  flow: MeasureFlow;
  /** a coda sign without explicit <sound> semantics (resolved by position later) */
  codaSign?: boolean;
}

interface PartPass {
  info: PartInfo;
  notes: RawNote[];
  measures: PartMeasureData[];
  tempos: { measure: number; offset: number; bpm: number }[];
  chords: { measure: number; offset: number; text: string }[];
  warnings: Set<string>;
}

export function parseMusicXml(xml: string): PlaybackScore {
  let root: XmlEl;
  try {
    root = parseXml(xml);
  } catch (e) {
    throw new MusicXmlError(e instanceof Error ? e.message : tr('Could not read XML.'));
  }
  if (root.tagName === 'score-timewise') throw new MusicXmlError(tr('Timewise MusicXML is not supported. Please export as standard (partwise) MusicXML.'));
  if (root.tagName !== 'score-partwise') throw new MusicXmlError(tr('This file is not a MusicXML score (root element <{tagName}>).', { tagName: root.tagName }));

  const title = text(path(root, 'work', 'work-title')) ?? text(child(root, 'movement-title')) ?? tr('Untitled score');
  const composer = text(kids(child(root, 'identification') ?? root, 'creator').find((c) => c.getAttribute('type') === 'composer'));

  // part-list metadata
  const partMeta = new Map<string, { name: string; program?: number }>();
  for (const sp of kids(child(root, 'part-list') ?? root, 'score-part')) {
    const id = sp.getAttribute('id') ?? '';
    const prog = num(path(sp, 'midi-instrument', 'midi-program'));
    partMeta.set(id, { name: text(child(sp, 'part-name')) ?? id, program: prog !== undefined ? prog - 1 : undefined });
  }

  const partEls = kids(root, 'part');
  if (!partEls.length) throw new MusicXmlError(tr('The score has no <part> elements.'));
  const passes = partEls.map((p, i) => readPart(p, i, partMeta));

  // ---- global measure table ----
  const nMeasures = Math.max(...passes.map((p) => p.measures.length));
  const measures: MeasureInfo[] = [];
  let timeSig: [number, number] = [4, 4];
  let fifths = 0;
  let beat = 0;
  for (let m = 0; m < nMeasures; m++) {
    const datas = passes.map((p) => p.measures[m]).filter(Boolean);
    const ts = datas.find((d) => d.timeSig)?.timeSig;
    if (ts) timeSig = ts;
    const k = datas.find((d) => d.fifths !== undefined)?.fifths;
    if (k !== undefined) fifths = k;
    const nominal = (timeSig[0] * 4) / timeSig[1];
    const observed = Math.max(0, ...datas.map((d) => d.observed));
    const implicit = datas.some((d) => d.implicit);
    const pickup = implicit || (m === 0 && observed > EPS && observed < nominal - EPS);
    const lengthBeats = round(pickup && observed > EPS ? observed : Math.max(observed, nominal));
    measures.push({ index: m, number: datas[0]?.number ?? String(m + 1), startBeat: round(beat), lengthBeats, timeSig: [...timeSig], fifths });
    beat += lengthBeats;
  }
  const totalBeats = round(beat);
  const at = (measure: number, offset: number) => round((measures[measure]?.startBeat ?? totalBeats) + offset);

  // ---- notes (ties merged, TAB duplicates folded) ----
  const notes: PlaybackNote[] = [];
  const warnings = new Set<string>();
  passes.forEach((p, partIndex) => {
    p.warnings.forEach((w) => warnings.add(w));
    const partNotes = mergeTies(p.notes, at, partIndex);
    notes.push(...foldTabStaff(partNotes, p.info));
  });
  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  // ---- tempo map ----
  const tempoRaw = passes.flatMap((p) => p.tempos.map((t) => ({ beat: at(t.measure, t.offset), bpm: t.bpm })));
  tempoRaw.sort((a, b) => a.beat - b.beat);
  const tempos: TempoEvent[] = [];
  for (const t of tempoRaw) {
    if (!(t.bpm > 0)) continue;
    const last = tempos[tempos.length - 1];
    if (last && Math.abs(last.beat - t.beat) < EPS) last.bpm = t.bpm;
    else if (!last || last.bpm !== t.bpm) tempos.push({ ...t });
  }
  if (!tempos.length || tempos[0].beat > EPS) tempos.unshift({ beat: 0, bpm: 120 });

  const chords: ChordSymbol[] = passes
    .flatMap((p) => p.chords.map((c) => ({ beat: at(c.measure, c.offset), measureIndex: c.measure, text: c.text })))
    .sort((a, b) => a.beat - b.beat);

  if (!notes.length) warnings.add(tr('No playable (pitched) notes were found.'));

  const flow: MeasureFlow[] = measures.map((_, m) => {
    const fs = passes.map((p) => p.measures[m]?.flow).filter((x): x is MeasureFlow => !!x);
    return {
      repeatForward: fs.some((x) => x.repeatForward) || undefined,
      repeatBackward: Math.max(0, ...fs.map((x) => x.repeatBackward ?? 0)) || undefined,
      ending: fs.find((x) => x.ending)?.ending,
      segno: fs.some((x) => x.segno) || undefined,
      codaStart: fs.some((x) => x.codaStart) || undefined,
      toCoda: fs.some((x) => x.toCoda) || undefined,
      fine: fs.some((x) => x.fine) || undefined,
      daCapo: fs.some((x) => x.daCapo) || undefined,
      dalSegno: fs.some((x) => x.dalSegno) || undefined,
    };
  });
  resolveCodaSigns(flow, measures.map((_, m) => passes.some((p) => p.measures[m]?.codaSign)));
  if (flow.some((x) => x.dalSegno) && !flow.some((x) => x.segno)) warnings.add(tr('D.S. found without a segno sign — jumping to the start instead.'));

  const written: PlaybackScore = {
    title,
    composer,
    source: 'musicxml',
    parts: passes.map((p) => p.info),
    notes,
    measures,
    tempos,
    chords,
    totalBeats,
    hasTab: notes.some((n) => n.tab),
    warnings: [...warnings],
  };
  return hasRepeats(flow) ? expandRepeats(written, flow) : written;
}

/* ------------------------------------------------------------------ */

function readPart(partEl: XmlEl, partIndex: number, meta: Map<string, { name: string; program?: number }>): PartPass {
  const id = partEl.getAttribute('id') ?? `P${partIndex + 1}`;
  const m = meta.get(id);
  const staves = new Map<number, StaffInfo>();
  const getStaff = (n: number) => {
    let s = staves.get(n);
    if (!s) staves.set(n, (s = { number: n, clef: 'G', isTab: false }));
    return s;
  };
  getStaff(1);

  const pass: PartPass = {
    info: { id, name: m?.name ?? id, staves: [], isGrandStaff: false, program: m?.program },
    notes: [],
    measures: [],
    tempos: [],
    chords: [],
    warnings: new Set(),
  };

  let divisions = 1;
  let transpose = 0;
  let velocity = 0.66;
  let activeEnding: number[] | undefined;
  /** grace notes waiting for their principal note */
  let pendingGrace: { midi: number; staff: number; voice: string; slash: boolean; chord: boolean }[] = [];

  kids(partEl, 'measure').forEach((measureEl, mi) => {
    const md: PartMeasureData = { observed: 0, implicit: measureEl.getAttribute('implicit') === 'yes', number: measureEl.getAttribute('number') ?? String(mi + 1), flow: { ending: activeEnding } };
    let endingEndsHere = false;
    pass.measures.push(md);
    let pos = 0;
    let lastStart = 0;
    const bump = () => {
      if (pos > md.observed) md.observed = pos;
    };

    for (const el of kids(measureEl)) {
      switch (el.tagName) {
        case 'attributes': {
          const d = num(child(el, 'divisions'));
          if (d && d > 0) divisions = d;
          const key = child(el, 'key');
          const f = num(child(key, 'fifths'));
          if (f !== undefined && md.fifths === undefined) md.fifths = f;
          const time = child(el, 'time');
          if (time) {
            const beatsStr = text(child(time, 'beats'));
            const bt = num(child(time, 'beat-type'));
            if (beatsStr && bt) {
              const b = beatsStr.split('+').reduce((a, s) => a + (Number(s) || 0), 0);
              if (b > 0) md.timeSig = [b, bt];
            }
          }
          const nStaves = num(child(el, 'staves'));
          if (nStaves) for (let s = 1; s <= nStaves; s++) getStaff(s);
          for (const clef of kids(el, 'clef')) {
            const st = getStaff(Number(clef.getAttribute('number') ?? 1));
            st.clef = text(child(clef, 'sign')) ?? st.clef;
            if (st.clef === 'TAB') st.isTab = true;
          }
          for (const sd of kids(el, 'staff-details')) {
            const st = getStaff(Number(sd.getAttribute('number') ?? 1));
            const tunings = kids(sd, 'staff-tuning')
              .map((t) => {
                const step = text(child(t, 'tuning-step'));
                const oct = num(child(t, 'tuning-octave'));
                if (!step || oct === undefined || STEP_PC[step] === undefined) return undefined;
                return { line: Number(t.getAttribute('line') ?? 0), midi: (oct + 1) * 12 + STEP_PC[step] + Math.round(num(child(t, 'tuning-alter')) ?? 0) };
              })
              .filter((x): x is { line: number; midi: number } => !!x)
              .sort((a, b) => a.line - b.line);
            if (tunings.length) {
              st.tuning = tunings.map((t) => t.midi);
              st.isTab = true;
            }
          }
          const tr = child(el, 'transpose');
          if (tr) transpose = Math.round((num(child(tr, 'chromatic')) ?? 0) + 12 * (num(child(tr, 'octave-change')) ?? 0));
          break;
        }
        case 'backup':
          pos -= (num(child(el, 'duration')) ?? 0) / divisions;
          if (pos < 0) pos = 0;
          break;
        case 'forward':
          pos += (num(child(el, 'duration')) ?? 0) / divisions;
          bump();
          break;
        case 'direction': {
          const offset = (num(child(el, 'offset')) ?? 0) / divisions;
          const sound = child(el, 'sound');
          const st = Number(sound?.getAttribute('tempo'));
          if (sound && st > 0) pass.tempos.push({ measure: mi, offset: Math.max(0, pos + offset), bpm: st });
          else {
            const metro = descendants(el, 'metronome')[0];
            const unit = text(child(metro, 'beat-unit'));
            const pm = num(child(metro, 'per-minute'));
            if (unit && pm && BEAT_UNIT[unit]) {
              const dots = kids(metro!, 'beat-unit-dot').length;
              const mult = dots === 1 ? 1.5 : dots === 2 ? 1.75 : 1;
              pass.tempos.push({ measure: mi, offset: Math.max(0, pos + offset), bpm: pm * BEAT_UNIT[unit] * mult });
            }
          }
          readNavigation(md, sound, descendants(el, 'segno').length > 0, descendants(el, 'coda').length > 0, descendants(el, 'words').map((w) => text(w) ?? '').join(' '));
          const dyn = descendants(el, 'dynamics')[0];
          if (dyn) {
            const mark = kids(dyn)[0]?.tagName;
            if (mark && DYNAMIC_VEL[mark] !== undefined) velocity = DYNAMIC_VEL[mark];
          }
          const sd = Number(sound?.getAttribute('dynamics'));
          if (sound && sd > 0) velocity = Math.min(1, (sd / 100) * 0.78);
          break;
        }
        case 'sound': {
          readNavigation(md, el, false, false, '');
          const st = Number(el.getAttribute('tempo'));
          if (st > 0) pass.tempos.push({ measure: mi, offset: pos, bpm: st });
          break;
        }
        case 'harmony': {
          const offset = (num(child(el, 'offset')) ?? 0) / divisions;
          const label = harmonyText(el);
          if (label) pass.chords.push({ measure: mi, offset: Math.max(0, pos + offset), text: label });
          break;
        }
        case 'barline': {
          const rpt = child(el, 'repeat');
          if (rpt?.getAttribute('direction') === 'forward') md.flow.repeatForward = true;
          if (rpt?.getAttribute('direction') === 'backward') md.flow.repeatBackward = Math.max(2, Number(rpt.getAttribute('times')) || 2);
          const ending = child(el, 'ending');
          if (ending) {
            const type = ending.getAttribute('type');
            const nums = (ending.getAttribute('number') ?? '1').split(/[^0-9]+/).map(Number).filter((n) => n > 0);
            if (type === 'start') {
              activeEnding = nums.length ? nums : [1];
              md.flow.ending = activeEnding;
            } else if (type === 'stop' || type === 'discontinue') {
              md.flow.ending = md.flow.ending ?? (nums.length ? nums : activeEnding);
              endingEndsHere = true;
            }
          }
          readNavigation(md, undefined, !!child(el, 'segno'), !!child(el, 'coda'), '');
          break;
        }
        case 'note': {
          if (child(el, 'cue')) break;
          if (child(el, 'grace')) {
            const gp = child(el, 'pitch');
            const gs = text(child(gp, 'step'));
            const go = num(child(gp, 'octave'));
            if (gp && gs && go !== undefined && STEP_PC[gs] !== undefined) {
              pendingGrace.push({
                midi: (go + 1) * 12 + STEP_PC[gs] + Math.round(num(child(gp, 'alter')) ?? 0) + transpose,
                staff: num(child(el, 'staff')) ?? 1,
                voice: text(child(el, 'voice')) ?? '1',
                slash: child(el, 'grace')?.getAttribute('slash') === 'yes',
                chord: !!child(el, 'chord'),
              });
            }
            break;
          }
          const dur = (num(child(el, 'duration')) ?? 0) / divisions;
          const isChord = !!child(el, 'chord');
          const start = isChord ? lastStart : pos;
          if (!isChord) {
            lastStart = pos;
            pos += dur;
            bump();
          }
          if (pendingGrace.length && !isChord) {
            if (!child(el, 'rest')) {
              // play graces as quick ornaments ending exactly on the principal note
              const slashed = pendingGrace.every((g) => g.slash);
              const gd = slashed ? 0.0625 : 0.125;
              const groups = pendingGrace.filter((g) => !g.chord).length;
              let k = -1;
              for (const g of pendingGrace) {
                if (!g.chord) k++;
                pass.notes.push({ measure: mi, offset: start - (groups - k) * gd, dur: gd * 0.95, midi: g.midi, velocity: velocity * 0.85, staff: g.staff, voice: g.voice, tieStart: false, tieStop: false });
              }
            }
            pendingGrace = [];
          }
          if (child(el, 'rest')) break;
          const pitch = child(el, 'pitch');
          if (!pitch) {
            if (child(el, 'unpitched')) pass.warnings.add(tr('Unpitched (percussion) notes are not played.'));
            break;
          }
          const step = text(child(pitch, 'step'));
          const oct = num(child(pitch, 'octave'));
          if (!step || oct === undefined || STEP_PC[step] === undefined) break;
          const midi = (oct + 1) * 12 + STEP_PC[step] + Math.round(num(child(pitch, 'alter')) ?? 0) + transpose;
          const ties = kids(el, 'tie').map((t) => t.getAttribute('type'));
          const tied = descendants(el, 'tied').map((t) => t.getAttribute('type'));
          const allTies = ties.length ? ties : tied;
          const strNum = num(path(el, 'notations', 'technical', 'string'));
          const fret = num(path(el, 'notations', 'technical', 'fret'));
          const noteDyn = Number(el.getAttribute('dynamics'));
          const staff = num(child(el, 'staff')) ?? 1;
          getStaff(staff);
          if (dur <= 0) break;
          pass.notes.push({
            measure: mi,
            offset: start,
            dur,
            midi,
            velocity: noteDyn > 0 ? Math.min(1, (noteDyn / 100) * 0.78) : velocity,
            staff,
            voice: text(child(el, 'voice')) ?? '1',
            tieStart: allTies.includes('start'),
            tieStop: allTies.includes('stop'),
            tab: strNum !== undefined && fret !== undefined ? { string: strNum, fret } : undefined,
          });
          break;
        }
        default:
          break;
      }
    }
    if (endingEndsHere) activeEnding = undefined;
  });

  const list = [...staves.values()].sort((a, b) => a.number - b.number);
  pass.info.staves = list;
  pass.info.isGrandStaff = list.length === 2 && list[0].clef === 'G' && list[1].clef === 'F';
  return pass;
}

function mergeTies(raw: RawNote[], at: (m: number, o: number) => number, part: number): PlaybackNote[] {
  const sorted = raw
    .map((r) => ({ r, start: Math.max(0, at(r.measure, r.offset)) }))
    .sort((a, b) => a.start - b.start || a.r.midi - b.r.midi);
  const out: PlaybackNote[] = [];
  /** open ties keyed by staff:midi */
  const open = new Map<string, PlaybackNote>();
  for (const { r, start } of sorted) {
    const key = `${r.staff}:${r.midi}`;
    const prev = r.tieStop ? open.get(key) : undefined;
    if (prev && Math.abs(prev.startBeat + prev.durationBeats - start) < 1e-3) {
      prev.durationBeats = round(prev.durationBeats + r.dur);
      if (!r.tieStart) open.delete(key);
      continue;
    }
    const note: PlaybackNote = {
      startBeat: start,
      durationBeats: round(r.dur),
      midi: r.midi,
      velocity: r.velocity,
      part,
      staff: r.staff,
      voice: r.voice,
      measureIndex: r.measure,
      tab: r.tab,
    };
    out.push(note);
    if (r.tieStart) open.set(key, note);
    else open.delete(key);
  }
  return out;
}

/**
 * Guitar scores often carry the same notes twice: on a notation staff and on a
 * TAB staff. Play them once: attach the TAB string/fret to the matching
 * notation note and drop the duplicate. Unmatched TAB notes are kept.
 */
function foldTabStaff(notes: PlaybackNote[], info: PartInfo): PlaybackNote[] {
  const tabStaves = new Set(info.staves.filter((s) => s.isTab).map((s) => s.number));
  const hasNotation = info.staves.some((s) => !s.isTab);
  if (!tabStaves.size || !hasNotation) return notes;
  const byPos = new Map<string, PlaybackNote>();
  for (const n of notes) if (!tabStaves.has(n.staff)) byPos.set(`${n.startBeat}:${n.midi}`, n);
  const out: PlaybackNote[] = [];
  for (const n of notes) {
    if (!tabStaves.has(n.staff)) {
      out.push(n);
      continue;
    }
    const twin = byPos.get(`${n.startBeat}:${n.midi}`);
    if (twin) {
      if (n.tab && !twin.tab) twin.tab = n.tab;
    } else out.push(n);
  }
  return out;
}

const KIND_SUFFIX: Record<string, string> = {
  major: '',
  minor: 'm',
  augmented: 'aug',
  diminished: 'dim',
  dominant: '7',
  'major-seventh': 'maj7',
  'minor-seventh': 'm7',
  'diminished-seventh': 'dim7',
  'augmented-seventh': 'aug7',
  'half-diminished': 'm7♭5',
  'major-minor': 'm(maj7)',
  'major-sixth': '6',
  'minor-sixth': 'm6',
  'dominant-ninth': '9',
  'major-ninth': 'maj9',
  'minor-ninth': 'm9',
  'dominant-11th': '11',
  'dominant-13th': '13',
  'suspended-second': 'sus2',
  'suspended-fourth': 'sus4',
  power: '5',
  none: 'N.C.',
};

const accidental = (alter: number | undefined) => (alter === 1 ? '♯' : alter === -1 ? '♭' : alter === 2 ? '𝄪' : alter === -2 ? '𝄫' : '');

function harmonyText(h: XmlEl): string | undefined {
  const root = child(h, 'root');
  const step = text(child(root, 'root-step'));
  const kindEl = child(h, 'kind');
  const kind = text(kindEl) ?? 'major';
  if (kind === 'none') return 'N.C.';
  if (!step) return undefined;
  const kindText = kindEl?.getAttribute('text');
  const suffix = kindText ?? KIND_SUFFIX[kind] ?? '';
  let label = step + accidental(num(child(root, 'root-alter'))) + suffix;
  const bass = child(h, 'bass');
  const bStep = text(child(bass, 'bass-step'));
  if (bStep) label += `/${bStep}${accidental(num(child(bass, 'bass-alter')))}`;
  return label;
}

/** Collect D.C./D.S./Segno/Coda/Fine information for a measure. */
function readNavigation(md: PartMeasureData, sound: XmlEl | undefined, segnoSign: boolean, codaSign: boolean, words: string) {
  const f = md.flow;
  const has = (a: string) => !!sound?.getAttribute(a);
  if (segnoSign || has('segno')) f.segno = true;
  if (has('coda')) f.codaStart = true;
  if (has('tocoda')) f.toCoda = true;
  if (has('fine')) f.fine = true;
  if (sound?.getAttribute('dacapo') === 'yes') f.daCapo = true;
  if (has('dalsegno')) f.dalSegno = true;
  if (codaSign && !has('coda') && !has('tocoda')) md.codaSign = true;
  const w = words.trim();
  if (!w || has('dacapo') || has('dalsegno') || has('fine') || has('tocoda')) return;
  if (/^(d\.?\s?c\.?|da\s+capo)(\s|$)/i.test(w)) f.daCapo = true;
  else if (/^(d\.?\s?s\.?|dal\s+segno)(\s|$)/i.test(w)) f.dalSegno = true;
  else if (/^fine\.?$/i.test(w)) f.fine = true;
  if (/\bto\s+coda\b/i.test(w)) f.toCoda = true;
}

/**
 * Coda signs exported without <sound> semantics: the first one after a
 * "To Coda" point (or the second of two signs) starts the coda; when there are
 * two signs and no explicit "To Coda", the first one is the jump point.
 */
function resolveCodaSigns(flow: MeasureFlow[], signs: boolean[]) {
  if (flow.some((f) => f.codaStart)) return;
  const idx = signs.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return;
  const to = flow.findIndex((f) => f.toCoda);
  if (to >= 0) {
    const start = idx.find((i) => i > to);
    if (start !== undefined) flow[start].codaStart = true;
  } else if (idx.length >= 2) {
    flow[idx[0]].toCoda = true;
    flow[idx[1]].codaStart = true;
  } else {
    flow[idx[0]].codaStart = true;
  }
}
