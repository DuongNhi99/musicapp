import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Plus, X, Volume2, Hand } from 'lucide-react';
import { Fretboard, posKey, type FretMark } from '@/components/music/Fretboard';
import { ChordDiagram } from '@/components/music/ChordDiagram';
import { Button } from '@/components/ui/Button';
import { Disclosure, Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { Badge } from '@/components/ui/display';
import { useInstrument } from '@/hooks/useInstrument';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import { gainToDb } from '@/services/audio/AudioEngine';
import { PRESET_META, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import { buildChord, chordPitchClasses, CHORD_TYPES } from '@/utils/music/chords';
import { scaleNotes, SCALE_TYPES } from '@/utils/music/scales';
import { DEFAULT_ROOTS, midiToName, pitchClass, pretty, pitchClassOfMidi } from '@/utils/music/notes';
import { generateVoicings, type FretVoicing } from '@/utils/music/fretVoicings';
import { TUNING_BY_ID, tuningMidi, tuningsFor, type FrettedInstrument } from '@/utils/music/tunings';
import { cn } from '@/utils/cn';
import { STRUM_PATTERNS, type StringNote } from './strumPatterns';
import { StrumEngine } from './StrumEngine';
import { useRecorder } from './useRecorder';
import { RecorderPanel } from './RecorderPanel';
import { LoadStateBadge } from './StudioHeader';
import { useScrollRow } from '@/hooks/useScrollRow';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

type Mode = 'play' | 'chords' | 'scales';

export interface FrettedStudioProps {
  kind: FrettedInstrument | 'bass-any';
  instrumentId: 'guitar' | 'bass' | 'ukulele';
  presets: InstrumentPresetId[];
  defaultTuning: string;
  tuningGroups: FrettedInstrument[];
  fretOptions: number[];
  defaultFrets: number;
  withChords: boolean;
  quickChords?: string[];
}

interface ChordSlot {
  root: string;
  type: string;
  voicing: FretVoicing;
}

export function FrettedStudio(props: FrettedStudioProps) {
  const { instrumentId, presets, defaultTuning, tuningGroups, fretOptions, defaultFrets, withChords } = props;
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const preferFlats = useSettings((s) => s.preferFlats);
  const storeKey = `musora-${instrumentId}`;
  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) || '{}') as Partial<{ preset: InstrumentPresetId; tuning: string; frets: number; capo: number; labels: 'none' | 'marked' | 'all' }>;
    } catch {
      return {};
    }
  }, [storeKey]);

  const [preset, setPreset] = useState<InstrumentPresetId>(saved.preset && presets.includes(saved.preset) ? saved.preset : presets[0]);
  const [tuningId, setTuningId] = useState(saved.tuning && TUNING_BY_ID[saved.tuning] ? saved.tuning : defaultTuning);
  const [frets, setFrets] = useState(saved.frets ?? defaultFrets);
  const [capo, setCapo] = useState(saved.capo ?? 0);
  const [labels, setLabels] = useState<'none' | 'marked' | 'all'>(saved.labels ?? 'marked');
  const [mode, setMode] = useState<Mode>(withChords ? 'chords' : 'play');
  const [volume, setVolume] = useState(0.85);
  const [active, setActive] = useState<Set<string>>(new Set());
  const [lastNote, setLastNote] = useState<string | null>(null);

  // chord mode
  const [root, setRoot] = useState('G');
  const [chordType, setChordType] = useState('maj');
  const [voicingIdx, setVoicingIdx] = useState(0);
  const [allChords, setAllChords] = useState(!props.quickChords);
  const [sequence, setSequence] = useState<ChordSlot[]>([]);
  const [patternId, setPatternId] = useState('folk');
  const [bpm, setBpm] = useState(84);
  const [strumming, setStrumming] = useState(false);
  const [currentSlot, setCurrentSlot] = useState<number | null>(null);

  // scale mode
  const [scaleRoot, setScaleRoot] = useState('A');
  const [scaleId, setScaleId] = useState(instrumentId === 'bass' ? 'major' : 'minor-pentatonic');

  const { instrument, loadState } = useInstrument(preset);
  const tuning = TUNING_BY_ID[tuningId];
  const openMidi = useMemo(() => tuningMidi(tuning), [tuning]);
  const soundingTuning = useMemo(() => openMidi.map((m) => m + capo), [openMidi, capo]);
  const stringNames = tuning.notes.map((n) => n.replace(/\d+$/, ''));
  const lastOnString = useRef(new Map<number, number>());
  const strumRef = useRef<StrumEngine | null>(null);

  useEffect(() => {
    localStorage.setItem(storeKey, JSON.stringify({ preset, tuning: tuningId, frets, capo, labels }));
  }, [storeKey, preset, tuningId, frets, capo, labels]);

  useEffect(() => {
    instrument?.setVolume(gainToDb(volume));
  }, [instrument, volume]);

  useEffect(() => {
    if (!instrument) return;
    const eng = new StrumEngine(instrument);
    strumRef.current = eng;
    return () => {
      eng.stop();
      strumRef.current = null;
      setStrumming(false);
    };
  }, [instrument]);

  const flash = useCallback((keys: string[]) => {
    setActive(new Set(keys));
    window.setTimeout(() => setActive((prev) => (keys.every((k) => prev.has(k)) && prev.size === keys.length ? new Set() : prev)), 260);
  }, []);

  const { api, capture, elapsed } = useRecorder(instrument);

  const playPosition = useCallback(
    (s: number, fret: number, midi: number) => {
      void ensureStarted();
      if (!instrument) return;
      const prev = lastOnString.current.get(s);
      if (prev !== undefined) {
        instrument.noteOff(prev);
        capture('off', prev);
      }
      instrument.noteOn(midi, 0.8);
      capture('on', midi, 0.8);
      lastOnString.current.set(s, midi);
      setLastNote(tr('{note} · string {string}, {place}', { note: pretty(midiToName(midi, preferFlats)), string: openMidi.length - s, place: fret === 0 ? (capo ? `capo ${capo}` : tr('open')) : tr('fret {fret}', { fret }) }));
      flash([posKey(s, fret)]);
    },
    [instrument, capture, ensureStarted, flash, openMidi.length, capo, preferFlats],
  );

  /* ----- chords ----- */
  const chord = useMemo(() => buildChord(root, chordType), [root, chordType]);
  const voicings = useMemo(() => {
    if (!withChords) return [];
    return generateVoicings({
      tuning: soundingTuning,
      chordPcs: chordPitchClasses(chord),
      rootPc: pitchClass(root),
      maxFret: Math.min(frets - capo, 15),
      reentrant: props.kind === 'ukulele',
      limit: 6,
    });
  }, [withChords, soundingTuning, chord, root, frets, capo, props.kind]);
  const voicing = voicings[Math.min(voicingIdx, voicings.length - 1)];

  useEffect(() => setVoicingIdx(0), [root, chordType, tuningId, capo]);

  const voicingNotes = useCallback(
    (v: FretVoicing): StringNote[] => v.frets.map((f, i) => (f === null ? null : { stringIndex: i, midi: soundingTuning[i] + f })).filter((x): x is StringNote => x !== null),
    [soundingTuning],
  );

  const voicingMarks = useCallback(
    (v: FretVoicing | undefined): Map<string, FretMark> => {
      const m = new Map<string, FretMark>();
      if (!v) return m;
      v.frets.forEach((f, i) => {
        if (f === null) return;
        const midi = soundingTuning[i] + f;
        const isRoot = pitchClassOfMidi(midi) === pitchClass(root);
        const abs = f === 0 ? 0 : f + capo;
        m.set(posKey(i, abs), { tone: isRoot ? 'root' : 'blue', label: midiToName(midi, preferFlats, false) });
      });
      return m;
    },
    [soundingTuning, capo, root, preferFlats],
  );

  const strumNow = async (v: FretVoicing | undefined, down = true) => {
    if (!v || !instrument) return;
    await ensureStarted();
    const notes = voicingNotes(v);
    const ordered = down ? notes : [...notes].reverse();
    instrument.playChord(
      ordered.map((n) => n.midi),
      2.4,
      undefined,
      0.8,
      down ? 0.012 : 0.009,
    );
    ordered.forEach((n) => capture('on', n.midi, 0.8));
    window.setTimeout(() => ordered.forEach((n) => capture('off', n.midi)), 1200);
    flash(notes.map((n) => posKey(n.stringIndex, (v.frets[n.stringIndex] ?? 0) === 0 ? 0 : (v.frets[n.stringIndex] ?? 0) + capo)));
  };

  const pattern = STRUM_PATTERNS.find((p) => p.id === patternId)!;

  const togglePattern = async () => {
    const eng = strumRef.current;
    if (!eng) return;
    if (strumming) {
      eng.stop();
      setStrumming(false);
      setCurrentSlot(null);
      return;
    }
    await ensureStarted();
    const slots = sequence.length ? sequence : voicing ? [{ root, type: chordType, voicing }] : [];
    if (!slots.length) return;
    eng.start({
      pattern,
      chords: slots.map((s) => voicingNotes(s.voicing)),
      bpm,
      loop: true,
      onStep: (e) => {
        setCurrentSlot(sequence.length ? e.chordIndex : null);
        const v = slots[e.chordIndex].voicing;
        if (e.strings.length) flash(e.strings.map((s) => posKey(s, (v.frets[s] ?? 0) === 0 ? 0 : (v.frets[s] ?? 0) + capo)));
      },
    });
    setStrumming(true);
  };

  // restart pattern when parameters change while playing
  useEffect(() => {
    if (!strumming) return;
    strumRef.current?.stop();
    setStrumming(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patternId, bpm, sequence, tuningId, capo]);

  /* ----- scales ----- */
  const scalePcs = useMemo(() => new Set(scaleNotes(scaleRoot, scaleId).map(pitchClass)), [scaleRoot, scaleId]);

  const shapesRow = useScrollRow(`${chord.symbol}:${voicingIdx}`);
  const marks = mode === 'chords' ? voicingMarks(sequence.length && currentSlot !== null ? sequence[currentSlot]?.voicing : voicing) : undefined;

  const tuningOptions = tuningGroups.flatMap((g) => tuningsFor(g)).map((t) => ({ value: t.id, label: t.name }));

  return (
    <div className="space-y-4">
      <div className="card p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Segmented
            label={tr('Mode')}
            value={mode}
            onChange={setMode}
            options={[...(withChords ? [{ value: 'chords' as Mode, label: tr('Chords') }] : []), { value: 'play' as Mode, label: tr('Free play') }, { value: 'scales' as Mode, label: tr('Scales') }]}
          />
          <div className="ml-auto hidden items-center gap-2 text-xs text-muted sm:flex" aria-live="polite">
            <Hand className="h-4 w-4" />
            <span className="font-mono">{lastNote ?? tr('Tap a string or fret')}</span>
          </div>
        </div>
        <Fretboard
          tuning={openMidi}
          frets={frets}
          capo={capo}
          marks={marks}
          scalePcs={mode === 'scales' ? scalePcs : undefined}
          rootPc={mode === 'scales' ? pitchClass(scaleRoot) : undefined}
          active={active}
          noteLabels={labels}
          preferFlats={preferFlats}
          onPlay={playPosition}
          stringNames={stringNames}
          ariaLabel={tr('{instrumentId} fretboard', { instrumentId })}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs text-subtle max-sm:-mb-2">
          <span className="flex min-w-0 flex-1 items-center gap-2 text-muted sm:hidden" aria-live="polite">
            <Hand className="h-4 w-4 shrink-0" />
            {lastNote ? <span className="font-mono">{lastNote}</span> : tr('Tap a string or fret')}
          </span>
          {/* phones show where the sound comes from under "Sound & setup" */}
          <span className={cn(loadState === 'ready' && 'max-sm:hidden')}>
            <LoadStateBadge state={loadState} readyLabel={`${PRESET_META[preset].name} · ${PRESET_META[preset].engine}`} />
          </span>
          {capo > 0 && <Badge tone="amber">{tr('Capo on fret {capo}', { capo })}</Badge>}
          <Button size="sm" variant="ghost" className="-mr-2 ml-auto" icon={<Square className="h-3.5 w-3.5" />} onClick={() => instrument?.releaseAll()}>
            {tr('Stop all notes')}
          </Button>
        </div>
      </div>

      {mode === 'chords' && withChords && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Panel
            title={tr('Chord')}
            action={
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => strumNow(voicing, true)} disabled={!voicing}>
                  {tr('Strum ↓')}
                </Button>
                <Button size="sm" onClick={() => strumNow(voicing, false)} disabled={!voicing} aria-label={tr('Up strum')}>
                  ↑
                </Button>
              </div>
            }
          >
            {props.quickChords && (
              <div className="mb-3 grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap">
                {props.quickChords.map((sym) => {
                  const m = /^([A-G][b#]?)(m?)(7?)$/.exec(sym)!;
                  const type = m[2] && m[3] ? 'm7' : m[2] ? 'min' : m[3] ? '7' : 'maj';
                  const isSel = root === m[1] && chordType === type;
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => {
                        setRoot(m[1]);
                        setChordType(type);
                      }}
                      className={cn('h-tap-md rounded-lg border font-mono text-sm font-bold sm:h-tap-sm sm:px-3', isSel ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated hover:border-line-strong')}
                    >
                      {pretty(sym)}
                    </button>
                  );
                })}
                <button type="button" aria-expanded={allChords} onClick={() => setAllChords((o) => !o)} className="col-span-6 h-tap-sm rounded-lg border border-line px-2 text-xs font-semibold text-muted hover:bg-elevated hover:text-fg sm:border-transparent">
                  {allChords ? tr('Fewer') : tr('All chords…')}
                </button>
              </div>
            )}
            {allChords && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <Select label={tr('Root')} value={root} onChange={setRoot} options={DEFAULT_ROOTS.map((r) => ({ value: r, label: pretty(r) }))} />
                <Select label={tr('Type')} value={chordType} onChange={setChordType} options={CHORD_TYPES.map((t) => ({ value: t.id, label: `${t.name}${t.suffix ? ` (${t.suffix})` : ''}` }))} />
              </div>
            )}
            {voicings.length === 0 ? (
              <p className="rounded-lg bg-elevated p-3 text-sm text-muted">{tr('No playable shape found for {symbol} in this tuning within reach. Try another tuning or capo.', { symbol: pretty(chord.symbol) })}</p>
            ) : (
              <div ref={shapesRow} className="scroll-row -mx-1 flex gap-2 px-1 pb-1">
                {voicings.map((v, i) => (
                  <button
                    key={v.frets.join(',')}
                    type="button"
                    onClick={() => {
                      setVoicingIdx(i);
                      void strumNow(v);
                    }}
                    className={cn('shrink-0 rounded-xl border p-2 transition-colors', i === voicingIdx ? 'border-amber bg-amber-soft' : 'border-line bg-elevated hover:border-line-strong')}
                    aria-pressed={i === voicingIdx}
                  >
                    <span className="sr-only">{tr('Play {chord}: {notes}', { chord: i === 0 ? chord.symbol : tr('{symbol} voicing {i}', { symbol: chord.symbol, i: i + 1 }), notes: v.frets.map((f) => (f === null ? 'x' : f)).join(' ') })}</span>
                    <ChordDiagram voicing={v} stringNames={stringNames} title={i === 0 ? chord.symbol : `${chord.symbol} (${i + 1})`} size={0.9} decorative />
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-muted">
              {trx('Notes: {notes}', { notes: <span className="font-mono text-fg">{chord.notes.map(pretty).join(' – ')}</span> })}
              {capo > 0 && tr(' · shapes shown relative to the capo')}
            </p>
          </Panel>
          <Panel title={tr('Strumming')}>
            <div className="space-y-3">
              <Select label={tr('Pattern')} value={patternId} onChange={setPatternId} options={STRUM_PATTERNS.map((p) => ({ value: p.id, label: `${p.kind === 'pick' ? tr('Pick · ') : ''}${p.name}` }))} />
              <div className="flex flex-wrap gap-1" aria-label={tr('Pattern steps')}>
                {pattern.steps.map((s, i) => (
                  <span key={i} className={cn('grid h-8 w-8 place-items-center rounded-md border font-mono text-xs font-bold', s === '-' ? 'border-line text-subtle' : 'border-line-strong bg-elevated text-fg', i % pattern.stepsPerBeat === 0 && 'ring-1 ring-amber/40')}>
                    {s === '-' ? '·' : s}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted">{pattern.description}</p>
              <Slider label={tr('Tempo')} value={bpm} min={40} max={180} onChange={setBpm} format={(v) => `${v} BPM`} />
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted">{tr('Chord sequence (1 bar each)')}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    disabled={!voicing || sequence.length >= 8}
                    onClick={() => voicing && setSequence((s) => [...s, { root, type: chordType, voicing }])}
                  >
                    {tr('Add {symbol}', { symbol: pretty(chord.symbol) })}
                  </Button>
                </div>
                {sequence.length === 0 ? (
                  <p className="text-xs text-subtle">{tr('Empty — the pattern loops the selected chord. Add chords to practise changes.')}</p>
                ) : (
                  <ol className="flex flex-wrap gap-1.5">
                    {sequence.map((s, i) => (
                      <li key={i} className={cn('flex items-center gap-1 rounded-lg border pl-3 font-mono text-sm font-bold', currentSlot === i ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated')}>
                        {pretty(buildChord(s.root, s.type).symbol)}
                        <button type="button" aria-label={tr('Remove chord')} onClick={() => setSequence((q) => q.filter((_, j) => j !== i))} className="grid h-tap-sm w-8 place-items-center text-subtle hover:text-fg">
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <Button variant={strumming ? 'danger' : 'primary'} className="w-full" icon={strumming ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={togglePattern} disabled={!voicing && !sequence.length}>
                {strumming ? tr('Stop pattern') : tr('Play pattern')}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {mode === 'scales' && (
        <Panel title={tr('Scale overlay')}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select label={tr('Key')} value={scaleRoot} onChange={setScaleRoot} options={DEFAULT_ROOTS.map((r) => ({ value: r, label: pretty(r) }))} />
            <Select label={tr('Scale')} value={scaleId} onChange={setScaleId} options={SCALE_TYPES.map((s) => ({ value: s.id, label: s.name }))} />
            <div className="text-sm">
              <span className="mb-1 block text-xs font-semibold text-muted">{tr('Notes')}</span>
              <span className="font-mono font-semibold">{scaleNotes(scaleRoot, scaleId).map(pretty).join(' ')}</span>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">{tr('Root notes are amber; tap any highlighted position to hear it.')}</p>
        </Panel>
      )}

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <Disclosure title={tr('Sound & setup')} hint={[PRESET_META[preset].name, tuning.name, capo > 0 && `capo ${capo}`].filter(Boolean).join(' · ')}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label={tr('Sound')} value={preset} onChange={(v) => setPreset(v as InstrumentPresetId)} options={presets.map((p) => ({ value: p, label: PRESET_META[p].name }))} />
            <Select label={tr('Tuning')} value={tuningId} onChange={setTuningId} options={tuningOptions} />
            <Select label={tr('Frets shown')} value={String(frets)} onChange={(v) => setFrets(Number(v))} options={fretOptions.map((f) => ({ value: String(f), label: tr('{f} frets', { f }) }))} />
            {withChords ? (
              <Select label={tr('Capo')} value={String(capo)} onChange={(v) => setCapo(Number(v))} options={Array.from({ length: 10 }, (_, i) => ({ value: String(i), label: i === 0 ? tr('No capo') : tr('Fret {i}', { i }) }))} />
            ) : (
              <div />
            )}
            <Select label={tr('Note names')} value={labels} onChange={setLabels} options={[{ value: 'marked', label: tr('On highlighted notes') }, { value: 'all', label: tr('Everywhere') }, { value: 'none', label: tr('Hidden') }]} />
            <Slider label={tr('Volume')} icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
          <p className="mt-2 text-xs text-subtle sm:hidden">{PRESET_META[preset].engine}</p>
        </Disclosure>
        <Disclosure title={tr('Record')} hint={api.isRecording ? <span className="font-semibold text-red">{tr('● Recording')}</span> : api.isPlaying ? tr('Playing take') : tr('Save what you play')}>
          <RecorderPanel api={api} instrument={instrumentId} preset={preset} elapsed={elapsed} />
        </Disclosure>
      </div>
    </div>
  );
}
