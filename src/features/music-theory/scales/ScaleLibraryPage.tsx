import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, ListPlus } from 'lucide-react';
import { useInstrument } from '@/hooks/useInstrument';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import { audioEngine } from '@/services/audio/AudioEngine';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import { db } from '@/services/storage/db';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { Badge, PageHeader } from '@/components/ui/display';
import { toast } from '@/components/feedback/toast';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { Fretboard, posKey, type FretMark } from '@/components/music/Fretboard';
import { SCALE_BY_ID, SCALE_TYPES, degreeFormula, scaleNotes, scaleSemitones, stepPattern } from '@/utils/music/scales';
import { getInterval } from '@/utils/music/intervals';
import { COMMON_ROOTS, nameToMidi, pitchClass, pitchClassOfMidi, pretty } from '@/utils/music/notes';
import { CIRCLE, describeKeySignature } from '@/utils/music/keys';
import { TUNING_BY_ID, tuningMidi } from '@/utils/music/tunings';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

type Exercise = 'updown' | 'thirds' | 'fours' | 'twooct';
const EXERCISES: { id: Exercise; label: string; desc: string }[] = [
  { id: 'updown', label: tr('Up & down'), desc: tr('One octave ascending and descending.') },
  { id: 'twooct', label: tr('Two octaves'), desc: tr('Extend the pattern across two octaves.') },
  { id: 'thirds', label: tr('In thirds'), desc: tr('1-3, 2-4, 3-5… builds interval awareness.') },
  { id: 'fours', label: tr('Groups of four'), desc: tr('1234, 2345, 3456… a classic finger sequence.') },
];

const GUITAR = TUNING_BY_ID['guitar-standard'];

function buildExercise(root: string, scaleId: string, ex: Exercise, octave = 4): number[] {
  const base = nameToMidi(`${root}${octave}`);
  const semis = scaleSemitones(scaleId);
  const n = semis.length;
  const deg = (i: number) => base + semis[((i % n) + n) % n] + 12 * Math.floor(i / n);
  const top = ex === 'twooct' ? n * 2 : n;
  const up = Array.from({ length: top + 1 }, (_, i) => deg(i));
  switch (ex) {
    case 'updown':
    case 'twooct':
      return [...up, ...up.slice(0, -1).reverse()];
    case 'thirds': {
      const out: number[] = [];
      for (let i = 0; i < n; i++) out.push(deg(i), deg(i + 2));
      out.push(deg(n));
      return out;
    }
    case 'fours': {
      const out: number[] = [];
      for (let i = 0; i <= n - 3; i++) for (let k = 0; k < 4; k++) out.push(deg(i + k));
      out.push(deg(n));
      return out;
    }
  }
}

export default function ScaleLibraryPage() {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const preferFlatsSetting = useSettings((s) => s.preferFlats);
  const [root, setRoot] = useState('C');
  const [scaleId, setScaleId] = useState('major');
  const [view, setView] = useState<'piano' | 'guitar'>('guitar');
  const [exercise, setExercise] = useState<Exercise>('updown');
  const [bpm, setBpm] = useState(100);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState<number | null>(null);
  const [position, setPosition] = useState(0); // guitar position window start fret
  const schedRef = useRef<LookaheadScheduler | null>(null);
  const { instrument } = useInstrument(view === 'guitar' ? 'nylon-guitar' : 'grand-piano');

  const scale = SCALE_BY_ID[scaleId];
  const notes = scaleNotes(root, scaleId);
  const pcs = useMemo(() => new Set(notes.map(pitchClass)), [notes]);
  const preferFlats = preferFlatsSetting || notes.some((n) => n.includes('b'));
  const seq = useMemo(() => buildExercise(root, scaleId, exercise, view === 'guitar' ? 3 : 4), [root, scaleId, exercise, view]);

  const stop = () => {
    schedRef.current?.stop();
    schedRef.current = null;
    setPlaying(false);
    setCurrent(null);
  };
  useEffect(() => stop, []);
  useEffect(() => stop(), [root, scaleId, exercise, view]);

  const play = async () => {
    if (playing) return stop();
    await ensureStarted();
    const dur = 60 / bpm / 2; // eighth notes
    const t0 = audioEngine.now() + 0.08;
    let i = 0;
    const sched = new LookaheadScheduler((_f, to) => {
      while (i < seq.length && t0 + i * dur < to) {
        const t = t0 + i * dur;
        const m = seq[i];
        instrument?.playNote(m, dur * 1.6, t, i === 0 ? 0.85 : 0.7);
        audioEngine.drawAt(t, () => setCurrent(m));
        i++;
      }
      if (i >= seq.length) {
        sched.stop();
        audioEngine.drawAt(t0 + seq.length * dur, () => {
          setPlaying(false);
          setCurrent(null);
        });
      }
    });
    schedRef.current = sched;
    sched.start(t0);
    setPlaying(true);
  };

  const highlights = useMemo(() => {
    const m = new Map<number, KeyTone>();
    for (let midi = 48; midi <= 84; midi++) if (pcs.has(pitchClassOfMidi(midi))) m.set(midi, pitchClassOfMidi(midi) === pitchClass(root) ? 'amber' : 'blue');
    if (current !== null) m.set(current, 'green');
    return m;
  }, [pcs, root, current]);

  // guitar: one-finger-per-fret fingering inside a 5-fret position window
  const guitarMarks = useMemo(() => {
    const marks = new Map<string, FretMark>();
    const tuning = tuningMidi(GUITAR);
    const lo = position;
    const hi = position + 4;
    tuning.forEach((open, s) => {
      for (let f = lo; f <= hi; f++) {
        const midi = open + f;
        if (!pcs.has(pitchClassOfMidi(midi))) continue;
        const finger = f === 0 ? 'o' : String(Math.min(4, Math.max(1, f - Math.max(1, lo) + 1)));
        const isRoot = pitchClassOfMidi(midi) === pitchClass(root);
        marks.set(posKey(s, f), { tone: current !== null && midi === current ? 'green' : isRoot ? 'root' : 'blue', label: finger });
      }
    });
    return marks;
  }, [pcs, root, position, current]);

  const keyInfo = scaleId === 'major' ? CIRCLE.find((k) => k.major === root || k.majorAlt === root) : scaleId === 'natural-minor' ? CIRCLE.find((k) => k.minor === root || k.minorAlt === root) : undefined;

  const addToPractice = async () => {
    const ref = `${root} ${scale.name}`;
    await db.practiceItems.add({ type: 'scale', ref, label: tr('Scale: {root} {name}', { root: pretty(root), name: scale.name }), done: false, createdAt: Date.now() });
    toast.success(tr('Added to practice list'), pretty(ref));
  };

  return (
    <div>
      <PageHeader title={tr('Scale Library')} subtitle={tr('Every common scale and mode with correct spelling, formula, sound and fingerings.')} />
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[160px_1fr_auto]">
        <Select label={tr('Key')} value={root} onChange={setRoot} options={COMMON_ROOTS.map((r) => ({ value: r, label: pretty(r) }))} />
        <Select
          label={tr('Scale')}
          value={scaleId}
          onChange={setScaleId}
          options={SCALE_TYPES.map((s) => ({ value: s.id, label: `${s.name} — ${tr(s.family)}` }))}
        />
        <div className="flex items-end">
          <Segmented label={tr('Instrument view')} value={view} onChange={setView} options={[{ value: 'guitar', label: tr('Guitar') }, { value: 'piano', label: tr('Piano') }]} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">
                {pretty(root)} {scale.name}
              </h2>
              <Badge tone="blue">{tr(scale.family)}</Badge>
              <Badge>{scale.mood}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">{scale.description}</p>
            <div className="mt-4 grid gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${notes.length}, minmax(0, 1fr))` }}>
              {notes.map((n, i) => {
                const iv = getInterval(scale.intervals[i]);
                const midi = nameToMidi(`${root}4`) + iv.semitones;
                return (
                  <button
                    key={n + i}
                    type="button"
                    onClick={async () => {
                      await ensureStarted();
                      instrument?.playNote(midi, 0.9);
                    }}
                    className={cn('flex flex-col items-center rounded-xl border py-2 transition-colors hover:border-line-strong', current !== null && pitchClassOfMidi(current) === pitchClass(n) ? 'border-green bg-green-soft' : i === 0 ? 'border-amber/50 bg-amber-soft' : 'border-line bg-elevated')}
                  >
                    <span className="sr-only">{tr('Play')} </span>
                    <span className="text-lg font-extrabold">{pretty(n)}</span>
                    <span className="font-mono text-2xs text-muted">{iv.degree}</span>
                  </button>
                );
              })}
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-2xs font-bold uppercase tracking-wider text-subtle">{tr('Step pattern')}</dt>
                <dd className="font-mono">{stepPattern(scaleId)}</dd>
              </div>
              <div>
                <dt className="text-2xs font-bold uppercase tracking-wider text-subtle">{tr('Formula')}</dt>
                <dd className="font-mono">{degreeFormula(scaleId)}</dd>
              </div>
              <div>
                <dt className="text-2xs font-bold uppercase tracking-wider text-subtle">{tr('Key signature')}</dt>
                <dd>{keyInfo ? describeKeySignature(keyInfo.accidentals) : scale.family === 'Modes' ? tr('Borrowed from its parent major scale') : '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="card p-3 sm:p-4">
            {view === 'piano' ? (
              <PianoKeyboard
                startMidi={48}
                endMidi={84}
                highlights={highlights}
                labels="all"
                preferFlats={preferFlats}
                showMinimap={false}
                height={150}
                minWhiteWidth={26}
                onNoteOn={(m, v) => {
                  void ensureStarted();
                  instrument?.noteOn(m, v);
                }}
                onNoteOff={(m) => instrument?.noteOff(m)}
                ariaLabel={tr('Piano showing {root} {name}', { root, name: scale.name })}
              />
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted">{tr('Position')}</span>
                  <Segmented label={tr('Fretboard position')} size="sm" value={position} onChange={setPosition} options={[0, 2, 5, 7, 9, 12].map((p) => ({ value: p, label: p === 0 ? tr('Open') : tr('Fret {p}', { p }) }))} />
                </div>
                <Fretboard
                  tuning={tuningMidi(GUITAR)}
                  frets={15}
                  marks={guitarMarks}
                  noteLabels="marked"
                  preferFlats={preferFlats}
                  onPlay={(_s, _f, m) => {
                    void ensureStarted();
                    instrument?.playNote(m, 1.2);
                  }}
                  ariaLabel={tr('Guitar fretboard showing {root} {name}', { root, name: scale.name })}
                />
                <p className="mt-2 text-xs text-muted">{tr('Numbers are suggested fingers (one finger per fret) for the selected position; “o” = open string. Amber = root.')}</p>
              </>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <Panel title={tr('Hear & practise')}>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {EXERCISES.map((e) => (
                  <button key={e.id} type="button" onClick={() => setExercise(e.id)} className={cn('min-h-tap-md rounded-lg border px-3 py-2 text-left text-xs font-semibold', exercise === e.id ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated hover:border-line-strong')} aria-pressed={exercise === e.id}>
                    {e.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">{EXERCISES.find((e) => e.id === exercise)?.desc}</p>
              <Slider label={tr('Tempo (eighth notes)')} value={bpm} min={40} max={200} onChange={setBpm} format={(v) => `${v} BPM`} />
              <Button variant={playing ? 'danger' : 'primary'} className="w-full" icon={playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={play}>
                {playing ? tr('Stop') : tr('Play exercise')}
              </Button>
              <Button variant="ghost" className="w-full" icon={<ListPlus className="h-4 w-4" />} onClick={addToPractice}>
                {tr('Add to practice list')}
              </Button>
            </div>
          </Panel>
          <Panel title={tr('Same notes, other names')}>
            <ul className="text-sm">
              {relatedModes(root, scaleId).map((r) => (
                <li key={r.label}>
                  <button type="button" className="min-h-tap-sm text-left hover:text-amber" onClick={() => { setRoot(r.root); setScaleId(r.scaleId); }}>
                    {pretty(r.label)}
                  </button>
                </li>
              ))}
              {relatedModes(root, scaleId).length === 0 && <li className="text-muted">{tr('This scale isn’t a mode of the major scale.')}</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const MODE_ORDER = ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'natural-minor', 'locrian'];

/** The seven diatonic modes sharing this scale's notes (when it is one of them). */
function relatedModes(root: string, scaleId: string): { root: string; scaleId: string; label: string }[] {
  const idx = MODE_ORDER.indexOf(scaleId);
  if (idx < 0) return [];
  const notes = scaleNotes(root, scaleId);
  return MODE_ORDER.map((id, k) => {
    const r = notes[(k - idx + 7) % 7];
    return { root: r, scaleId: id, label: `${r} ${SCALE_BY_ID[id].name}` };
  }).filter((m) => m.scaleId !== scaleId);
}
