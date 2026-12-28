import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SightLevel } from '@/services/notation/sightReading';
import { FileMusic, Keyboard, ListMusic, ZoomIn, ZoomOut } from 'lucide-react';
import { PageHeader, Badge, SampleTag } from '@/components/ui/display';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { useInstrument } from '@/hooks/useInstrument';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useAudio } from '@/stores/audioStore';
import type { InstrumentPresetId } from '@/services/audio/instruments/presets';
import { MusicXmlError } from '@/services/notation/musicxml';
import { trackKey, type PlaybackScore } from '@/services/notation/types';
import { isBlackKey, pretty } from '@/utils/music/notes';
import { SAMPLE_SCORES, type SampleScore } from './catalog';
import { ImportError, loadFile, loadRecentImport, loadSample, type LoadedScore, loadSightReading } from './loadScore';
import { DEFAULT_PREFS, forgetImport, loadPrefs, loadRecent, rememberImport, savePrefs, type PracticeMode, type RecentImport, type SheetPrefs } from './prefs';
import { applyMode, scoreTracks, type PlayerSettings } from './settings';
import { useEngineStatus, usePlayhead, useSheetEngine } from './hooks';
import { NotationView } from './components/NotationView';
import { PianoRollView } from './components/PianoRollView';
import { TransportBar } from './components/TransportBar';
import { PracticePanel } from './components/PracticePanel';
import { KeyboardPanel, SHEET_KEYS } from './components/KeyboardPanel';
import { FallingNotes } from './components/FallingNotes';
import { FretboardPanel } from './components/FretboardPanel';
import { LyrePanel } from './components/LyrePanel';
import { ViolinPanel } from './components/ViolinPanel';
import { Segmented } from '@/components/ui/controls';
import { useLyre } from '@/stores/lyreStore';
import { countPlayable, fitToLyre, lyreStrings } from '@/utils/music/lyre';
import { fitToViolin, onViolin, VIOLIN_HIGH, VIOLIN_LOW } from '@/utils/music/violin';
import { ScorePicker } from './components/ScorePicker';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** sound that goes with the on-screen instrument; the piano view uses whatever suits the score */
const SURFACE_PRESET: Partial<Record<SheetPrefs['surface'], InstrumentPresetId>> = { lyre: 'lyre', violin: 'violin' };
const VIOLIN_NOTES: ReadonlySet<number> = new Set(Array.from({ length: VIOLIN_HIGH - VIOLIN_LOW + 1 }, (_, i) => VIOLIN_LOW + i));

function defaultPresetFor(loaded: LoadedScore): InstrumentPresetId {
  if (loaded.origin.kind === 'sample' && loaded.origin.sample.instrument === 'guitar') return 'acoustic-guitar';
  if (loaded.origin.kind === 'sample' && loaded.origin.sample.instrument === 'lyre') return 'lyre';
  if (loaded.origin.kind === 'sample' && loaded.origin.sample.instrument === 'violin') return 'violin';
  if (loaded.score.hasTab) return 'acoustic-guitar';
  const prog = loaded.score.parts[0]?.program;
  if (prog !== undefined && prog >= 24 && prog <= 31) return 'acoustic-guitar';
  if (prog !== undefined && prog >= 32 && prog <= 39) return 'bass-guitar';
  if (prog === 46) return 'lyre'; // General MIDI orchestral harp
  if (prog === 40 || prog === 110) return 'violin'; // violin, fiddle
  return 'grand-piano';
}

function initialSettings(p: SheetPrefs): PlayerSettings {
  return {
    mode: p.mode,
    speed: p.mode === 'slow' ? 0.6 : p.speed,
    tempoOverride: null,
    transpose: 0,
    countIn: p.countIn,
    metronome: p.metronome,
    follow: p.follow,
    loopOn: p.mode === 'loop',
    loop: { from: 0, to: 1 },
    userTracks: [],
    waitForNotes: p.mode === 'wait',
    challenge: p.mode === 'challenge',
  };
}

function errorMessage(e: unknown): string {
  if (e instanceof ImportError || e instanceof MusicXmlError) return e.message;
  if (e instanceof Error) return e.message;
  return tr('Something went wrong while opening the score.');
}

/** Keyboard range covering the score (C to C, at least three octaves). */
function keyboardRange(score: PlaybackScore | undefined, transpose: number): [number, number] {
  if (!score || !score.notes.length) return [48, 84];
  let lo = Math.min(...score.notes.map((n) => n.midi)) + transpose;
  let hi = Math.max(...score.notes.map((n) => n.midi)) + transpose;
  lo = Math.max(21, Math.floor(Math.min(lo, 60 - 12) / 12) * 12);
  hi = Math.min(108, Math.ceil((Math.max(hi, 72) + 1) / 12) * 12);
  while (hi - lo < 36 && hi < 108) hi += 12;
  while (isBlackKey(lo)) lo--;
  while (isBlackKey(hi)) hi++;
  return [lo, hi];
}

export default function SheetPlayerPage() {
  usePracticeActivity('sheet');

  const [prefs, setPrefs] = useState<SheetPrefs>(() => {
    const p = loadPrefs();
    if (p.zoom === DEFAULT_PREFS.zoom && typeof window !== 'undefined' && window.innerWidth < 640) p.zoom = 0.65;
    // deep links from the studios: /sheet?view=falling, /sheet?view=lyre, /sheet?view=violin
    const deepLink = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null;
    if (deepLink === 'lyre' || deepLink === 'violin') {
      p.surface = deepLink;
      p.showKeyboard = true;
      if (p.lastSampleId === DEFAULT_PREFS.lastSampleId) p.lastSampleId = deepLink === 'lyre' ? 'scarborough-fair' : 'twinkle-violin';
    }
    if (deepLink === 'falling') {
      p.surface = 'piano';
      p.showFalling = true;
      p.showKeyboard = true;
      // the default piece is a guitar etude; keyboard players start on a piano one
      if (p.lastSampleId === DEFAULT_PREFS.lastSampleId) p.lastSampleId = 'ode-to-joy';
    }
    return { ...DEFAULT_PREFS, ...p };
  });
  const [loaded, setLoaded] = useState<LoadedScore | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recent, setRecent] = useState<RecentImport[]>(loadRecent);
  const [settings, setSettings] = useState<PlayerSettings>(() => initialSettings(prefs));
  const [preset, setPreset] = useState<InstrumentPresetId>('grand-piano');
  const [pressed, setPressed] = useState<ReadonlySet<number>>(() => new Set());
  const [baseMidi, setBaseMidi] = useState(60);
  const onLyre = prefs.surface === 'lyre';
  const onViolinView = prefs.surface === 'violin';
  const surfaceRef = useRef(prefs.surface);
  surfaceRef.current = prefs.surface;
  const lyre = useLyre();

  const { instrument, loadState } = useInstrument(preset);
  const score = loaded?.score ?? null;
  const engine = useSheetEngine(score);
  const status = useEngineStatus(engine);
  const view = usePlayhead(engine);
  const tracks = useMemo(() => (score ? scoreTracks(score) : []), [score]);
  const measureCount = score?.measures.length ?? 0;

  /* ---------------- loading ---------------- */

  const loadSeq = useRef(0);
  const open = useCallback(async (job: () => Promise<LoadedScore> | LoadedScore, after?: (l: LoadedScore) => void) => {
    const seq = ++loadSeq.current;
    setBusy(true);
    setError(null);
    try {
      const l = await job();
      if (seq !== loadSeq.current) return;
      setRenderError(null);
      setLoaded(l);
      setPreset(SURFACE_PRESET[surfaceRef.current] ?? defaultPresetFor(l));
      setPickerOpen(false);
      after?.(l);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      const msg = errorMessage(e);
      toast.error(tr('Could not open score'), msg);
      setError((prev) => (loaded ? prev : msg));
    } finally {
      if (seq === loadSeq.current) setBusy(false);
    }
  }, [loaded]);

  // Sight reading: a brand-new melody each time, opened in Wait mode (or kept in Challenge)
  const newSightReading = useCallback(
    (level: SightLevel) => {
      void open(
        () => loadSightReading(level),
        () => setSettings((s) => (s.challenge ? { ...s, follow: true } : { ...s, mode: 'wait', waitForNotes: true, challenge: false, follow: true, loopOn: false })),
      );
    },
    [open],
  );

  const pickSample = useCallback(
    (s: SampleScore) => {
      void open(
        () => loadSample(s),
        () => {
          const surface = s.instrument === 'lyre' || s.instrument === 'violin' ? s.instrument : null;
          setPrefs((p) => ({ ...p, lastSampleId: s.id, ...(surface ? { surface } : {}) }));
          if (surface) setPreset(surface);
        },
      );
    },
    [open],
  );

  // first load: last used sample (or the first one)
  const didInit = useRef(false);
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    const s = SAMPLE_SCORES.find((x) => x.id === prefs.lastSampleId) ?? SAMPLE_SCORES[0];
    pickSample(s);
  }, [pickSample, prefs.lastSampleId]);

  const importFile = useCallback(
    (f: File) => {
      void open(async () => {
        const { loaded: l, raw } = await loadFile(f);
        setRecent(rememberImport(f.name, raw.kind, raw.data));
        return l;
      });
    },
    [open],
  );

  // reset score-dependent settings when a new score arrives
  useEffect(() => {
    if (!score) return;
    const n = score.measures.length;
    const t = scoreTracks(score);
    setSettings((s) => ({
      ...s,
      tempoOverride: null,
      transpose: 0,
      loop: { from: 0, to: Math.min(n - 1, 1) },
      userTracks: s.waitForNotes || s.challenge ? t.map((x) => x.key) : [],
    }));
  }, [score]);

  /* ---------------- lyre & violin ---------------- */

  const lyreSet = useMemo(() => lyreStrings(lyre.size, lyre.tunedTo), [lyre.size, lyre.tunedTo]);
  /** pitches the on-screen instrument has; null = all of them */
  const playable = useMemo(() => (onLyre ? new Set(lyreSet.map((s) => s.midi)) : onViolinView ? VIOLIN_NOTES : null), [onLyre, onViolinView, lyreSet]);
  /** the notes that should land on the instrument: the user's part, or everything while just listening */
  const myPart = useMemo(() => {
    if (!score) return [];
    const mine = score.notes.filter((n) => settings.userTracks.includes(trackKey(n)));
    return (mine.length ? mine : score.notes).map((n) => n.midi);
  }, [score, settings.userTracks]);
  const lyrePlayable = useMemo(() => countPlayable(myPart, lyreSet, settings.transpose), [myPart, lyreSet, settings.transpose]);
  const lyreFit = useMemo(() => (onLyre ? fitToLyre(myPart, lyre.size) : null), [onLyre, myPart, lyre.size]);
  const violinPlayable = useMemo(() => myPart.filter((m) => onViolin(m + settings.transpose)).length, [myPart, settings.transpose]);
  const violinFit = useMemo(() => (onViolinView ? fitToViolin(myPart, settings.transpose) : null), [onViolinView, myPart, settings.transpose]);
  const myStaves = settings.userTracks.length || tracks.length;

  const setSurface = useCallback(
    (surface: SheetPrefs['surface']) => {
      setPrefs((p) => ({ ...p, surface }));
      setPressed(new Set());
      setPreset(SURFACE_PRESET[surface] ?? (loaded ? defaultPresetFor(loaded) : 'grand-piano'));
    },
    [loaded],
  );
  const patchLyre = lyre.patch;
  const fitLyre = useCallback(() => {
    const fit = lyreFit;
    if (!fit) return;
    patchLyre({ tunedTo: fit.key });
    setSettings((s) => ({ ...s, transpose: fit.transpose }));
    const left = fit.total - fit.playable;
    const how = `${tr('Tuned to {key} major', { key: pretty(fit.key) })}${fit.transpose ? tr(', transposed {semitones}', { semitones: `${fit.transpose > 0 ? '+' : ''}${fit.transpose}` }) : ''}`;
    toast.info(left ? tr('{playable} of {total} notes fit', { playable: fit.playable, total: fit.total }) : tr('Every note fits your lyre'), `${how}.`);
  }, [lyreFit, patchLyre]);

  const surfaceSwitch = useMemo(
    () => (
      <Segmented
        label={tr('Instrument below the score')}
        size="sm"
        value={prefs.surface}
        onChange={setSurface}
        options={[
          { value: 'piano', label: tr('Piano') },
          { value: 'lyre', label: tr('Lyre') },
          { value: 'violin', label: tr('Violin') },
        ]}
      />
    ),
    [prefs.surface, setSurface],
  );

  /* ---------------- engine wiring ---------------- */

  useEffect(() => {
    engine?.setInstrument(instrument);
  }, [engine, instrument]);

  useEffect(() => {
    if (!engine) return;
    engine.setOptions({
      speed: settings.speed,
      tempoOverride: settings.tempoOverride,
      transpose: settings.transpose,
      countInBars: settings.countIn,
      metronome: settings.metronome,
      loop: settings.loopOn ? settings.loop : null,
      userTracks: new Set(settings.userTracks),
      playable,
      waitForNotes: settings.waitForNotes,
      challenge: settings.challenge,
    });
  }, [engine, settings, playable]);

  // persist light preferences
  useEffect(() => {
    savePrefs({ ...prefs, mode: settings.mode, speed: settings.speed, countIn: settings.countIn, metronome: settings.metronome, follow: settings.follow });
  }, [prefs, settings.mode, settings.speed, settings.countIn, settings.metronome, settings.follow]);

  // end-of-score summary (wait mode gives an honest accuracy figure)
  const lastEnded = useRef<number | null>(null);
  useEffect(() => {
    if (!status.endedAt || status.endedAt === lastEnded.current) return;
    lastEnded.current = status.endedAt;
    const st = status.stats;
    const ch = status.challenge;
    if (settings.challenge && ch.expected > 0) {
      toast.success(tr('Challenge: {accuracy}%', { accuracy: Math.round(ch.accuracy * 100) }), tr('{hits}/{expected} notes on time · {misses} missed · {wrong} wrong/off-time · avg {meanAbsOffsetMs} ms off', { hits: ch.hits, expected: ch.expected, misses: ch.misses, wrong: ch.wrong, meanAbsOffsetMs: Math.round(ch.meanAbsOffsetMs) }));
    } else if (settings.waitForNotes && st.prompts > 0) toast.success(tr('Finished!'), tr('{cleanHits}/{prompts} played right first time · {wrongNotes} wrong notes', { cleanHits: st.cleanHits, prompts: st.prompts, wrongNotes: st.wrongNotes }));
    else toast.info(tr('Finished'), tr('Playback reached the end of the score.'));
  }, [status.endedAt, status.stats, status.challenge, settings.waitForNotes, settings.challenge]);

  /* ---------------- actions ---------------- */

  const patch = useCallback((p: Partial<PlayerSettings>) => setSettings((s) => ({ ...s, ...p })), []);

  const onMode = useCallback(
    (mode: PracticeMode) => {
      setSettings((s) => ({ ...s, ...applyMode(mode, s, { currentMeasure: view.measureIndex, measureCount: Math.max(1, measureCount), tracks }) }));
      if (mode === 'wait') setPrefs((p) => ({ ...p, showKeyboard: true }));
    },
    [view.measureIndex, measureCount, tracks],
  );

  const togglePlay = useCallback(async () => {
    if (!engine) return;
    const st = engine.status.state;
    if (st === 'playing' || st === 'countin' || st === 'waiting') {
      engine.pause();
      return;
    }
    const ok = await useAudio.getState().ensureStarted();
    if (!ok) {
      toast.error(tr('Audio is blocked'), tr('Tap anywhere on the page and try again.'));
      return;
    }
    void engine.play();
  }, [engine]);

  const toggleLoop = useCallback(() => {
    setSettings((s) => {
      if (s.loopOn) return { ...s, loopOn: false, mode: s.mode === 'loop' ? 'follow' : s.mode };
      const valid = s.loop.to >= s.loop.from && s.loop.to < measureCount;
      const from = view.measureIndex;
      return { ...s, loopOn: true, loop: valid && s.loop.to > s.loop.from ? s.loop : { from, to: Math.min(measureCount - 1, from + 1) } };
    });
  }, [measureCount, view.measureIndex]);

  const seekMeasure = useCallback((i: number) => engine?.seekMeasure(i), [engine]);

  // live input (on-screen keyboard and computer keys)
  const noteOn = useCallback(
    (midi: number, velocity = 0.8) => {
      if (playable && !playable.has(midi)) return; // not on this instrument
      void useAudio.getState().ensureStarted();
      instrument?.noteOn(midi, velocity);
      engine?.userNoteOn(midi);
      setPressed((p) => new Set(p).add(midi));
    },
    [instrument, engine, playable],
  );
  const noteOff = useCallback(
    (midi: number) => {
      // lyre strings ring on after the finger leaves them
      if (preset !== 'lyre') instrument?.noteOff(midi);
      setPressed((p) => {
        const n = new Set(p);
        n.delete(midi);
        return n;
      });
    },
    [instrument, preset],
  );

  const heldKeys = useRef(new Map<string, number>());
  useGlobalKeys({
    onDown: (e) => {
      const target = e.target as HTMLElement | null;
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (target?.tagName === 'INPUT') return; // let focused sliders handle arrows
        e.preventDefault();
        engine?.stepMeasure(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'l') {
        toggleLoop();
        return;
      }
      if (k === 'z' || k === 'x') {
        setBaseMidi((b) => Math.max(24, Math.min(96, b + (k === 'z' ? -12 : 12))));
        return;
      }
      const off = SHEET_KEYS[k];
      if (off === undefined || heldKeys.current.has(k)) return;
      const midi = baseMidi + off;
      heldKeys.current.set(k, midi);
      noteOn(midi, 0.75);
    },
    onUp: (e) => {
      const k = e.key.toLowerCase();
      const midi = heldKeys.current.get(k);
      if (midi === undefined) return;
      heldKeys.current.delete(k);
      noteOff(midi);
    },
  });

  /* ---------------- derived view data ---------------- */

  const userSet = useMemo(() => new Set(settings.userTracks), [settings.userTracks]);
  const highlights = useMemo(() => {
    const m = new Map<number, KeyTone>();
    for (const n of view.sounding) m.set(n.midi + settings.transpose, userSet.has(trackKey(n)) ? 'green' : 'blue');
    status.waitingFor?.forEach((midi) => m.set(midi, 'green'));
    return m;
  }, [view.sounding, settings.transpose, userSet, status.waitingFor]);
  const userTrackSet = useMemo(() => new Set(settings.userTracks), [settings.userTracks]);
  const [kbLo, kbHi] = useMemo(() => keyboardRange(score ?? undefined, settings.transpose), [score, settings.transpose]);
  const focusMidi = status.waitingFor?.[0] ?? view.sounding[0]?.midi;

  const effectiveBpm = engine ? engine.tempo.bpmAt(score?.measures[view.measureIndex]?.startBeat ?? 0) * engine.rate : 120;
  const tabTuning = useMemo(() => score?.parts.flatMap((p) => p.staves).find((s) => s.tuning)?.tuning ?? [40, 45, 50, 55, 59, 64], [score]);
  const currentChord = useMemo(() => {
    if (!score?.chords.length || !engine) return null;
    const m = score.measures[view.measureIndex];
    if (!m) return null;
    const beat = m.startBeat + (view.beat - 1) * (m.lengthBeats / Math.max(1, view.beatsInMeasure));
    let c: string | null = null;
    for (const ch of score.chords) {
      if (ch.beat <= beat + 1e-6) c = ch.text;
      else break;
    }
    return c;
  }, [score, engine, view.measureIndex, view.beat, view.beatsInMeasure]);

  const origin = loaded?.origin;
  const showNotation = !!loaded?.xml && !renderError;
  const zoom = prefs.zoom;
  const setZoom = (z: number) => setPrefs((p) => ({ ...p, zoom: Math.round(Math.max(0.5, Math.min(1.5, z)) * 100) / 100 }));

  return (
    <div>
      <PageHeader
        toolFirst
        title={tr('Sheet Player')}
        icon={<FileMusic className="h-5 w-5" />}
        subtitle={tr('Read along, slow down, loop and play your part — with real audio-clock timing.')}
        actions={
          <Button icon={<ListMusic className="h-4 w-4" />} onClick={() => setPickerOpen(true)}>
            {tr('Scores & import')}
          </Button>
        }
      />

      {!loaded && busy && <LoadingBlock label={tr('Opening score…')} />}
      {!loaded && !busy && error && (
        <ErrorState
          title={tr("Couldn't open a score")}
          description={error}
          action={
            <Button variant="primary" onClick={() => setPickerOpen(true)}>
              {tr('Choose a score')}
            </Button>
          }
        />
      )}

      {loaded && engine && score && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex min-w-0 flex-col gap-3">
              {/* score header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-fg sm:text-lg">{score.title}</h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    {score.composer && <span className="truncate">{score.composer}</span>}
                    {origin?.kind === 'sample' ? <SampleTag /> : origin?.kind === 'generated' ? <Badge tone="blue">{tr('Generated sight-reading')}</Badge> : <Badge tone="amber">{tr('Imported')}</Badge>}
                    {origin?.kind === 'sample' && <Badge>{origin.sample.license}</Badge>}
                    <Badge>{score.source === 'midi' ? 'MIDI' : tr('MusicXML')}</Badge>
                    {score.measures[0] && (
                      <Badge>
                        <span className="font-mono">
                          {score.measures[view.measureIndex]?.timeSig.join('/') ?? score.measures[0].timeSig.join('/')}
                        </span>
                      </Badge>
                    )}
                    {currentChord && (
                      <Badge tone="blue">
                        {trx('Chord {currentChord}', { currentChord: <span className="font-mono">{currentChord}</span> })}
                      </Badge>
                    )}
                    {busy && <Badge tone="amber">{tr('Loading…')}</Badge>}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <IconButton label={tr('Zoom out')} size="sm" onClick={() => setZoom(zoom - 0.1)} disabled={zoom <= 0.5}>
                    <ZoomOut className="h-4 w-4" />
                  </IconButton>
                  <span className="w-10 text-center font-mono text-xs tabular text-muted">{Math.round(zoom * 100)}%</span>
                  <IconButton label={tr('Zoom in')} size="sm" onClick={() => setZoom(zoom + 0.1)} disabled={zoom >= 1.5}>
                    <ZoomIn className="h-4 w-4" />
                  </IconButton>
                  <IconButton label={`${prefs.showKeyboard ? tr('Hide') : tr('Show')} ${prefs.surface === 'piano' ? tr('keyboard') : prefs.surface}`} size="sm" active={prefs.showKeyboard} onClick={() => setPrefs((p) => ({ ...p, showKeyboard: !p.showKeyboard }))}>
                    <Keyboard className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>

              {score.warnings.length > 0 && (
                <ul className="rounded-lg border border-amber/30 bg-amber-soft px-3 py-2 text-xs text-muted">
                  {score.warnings.map((w) => (
                    <li key={w}>• {w}</li>
                  ))}
                </ul>
              )}

              {showNotation ? (
                <NotationView
                  xml={loaded.xml!}
                  engine={engine}
                  zoom={zoom}
                  follow={settings.follow}
                  loop={settings.loopOn ? settings.loop : null}
                  onMeasureClick={seekMeasure}
                  onRenderError={setRenderError}
                  className="h-[52vh] min-h-[280px] lg:h-[calc(100dvh-24rem)] lg:min-h-[360px]"
                />
              ) : (
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-muted">
                    <span className="font-semibold text-fg">{tr('Piano roll')}</span> —{' '}
                    {renderError ? tr("the notation couldn't be drawn ({renderError}). Playback is unaffected.", { renderError }) : tr('MIDI files contain no notation (no clefs, spelling or rhythm engraving), so notes are shown as bars over time.')}
                  </p>
                  <PianoRollView engine={engine} loop={settings.loopOn ? settings.loop : null} onMeasureClick={seekMeasure} zoom={zoom / 0.85} />
                </div>
              )}

              {prefs.showKeyboard && onLyre && (
                <LyrePanel
                  strings={lyreSet}
                  mirrored={lyre.mirrored}
                  highlights={highlights}
                  activeNotes={pressed}
                  baseMidi={baseMidi}
                  onNoteOn={noteOn}
                  onNoteOff={noteOff}
                  focusMidi={focusMidi}
                  playable={lyrePlayable}
                  total={myPart.length}
                  hasUserPart={settings.userTracks.length > 0}
                  canImprove={!!lyreFit && lyreFit.playable > lyrePlayable}
                  severalStaves={myStaves > 1}
                  onFit={fitLyre}
                  surfaceSwitch={surfaceSwitch}
                />
              )}
              {prefs.showKeyboard && onViolinView && (
                <ViolinPanel
                  highlights={highlights}
                  pressed={pressed}
                  hits={status.waitHits}
                  baseMidi={baseMidi}
                  onNoteOn={noteOn}
                  onNoteOff={noteOff}
                  playable={violinPlayable}
                  total={myPart.length}
                  hasUserPart={settings.userTracks.length > 0}
                  octaveShift={violinFit && violinFit.playable > violinPlayable ? violinFit.transpose - settings.transpose : 0}
                  onShift={(d) => patch({ transpose: settings.transpose + d })}
                  surfaceSwitch={surfaceSwitch}
                />
              )}
              {prefs.showKeyboard && prefs.surface === 'piano' && (
                <KeyboardPanel
                  surfaceSwitch={surfaceSwitch}
                  startMidi={kbLo}
                  endMidi={kbHi}
                  highlights={highlights}
                  activeNotes={pressed}
                  baseMidi={baseMidi}
                  onNoteOn={noteOn}
                  onNoteOff={noteOff}
                  focusMidi={focusMidi}
                  fallingOn={prefs.showFalling}
                  onToggleFalling={() => setPrefs((p) => ({ ...p, showFalling: !p.showFalling }))}
                  falling={prefs.showFalling ? <FallingNotes engine={engine} startMidi={kbLo} endMidi={kbHi} transpose={settings.transpose} userTracks={userTrackSet} /> : undefined}
                />
              )}
              {score.hasTab && <FretboardPanel tuning={tabTuning} sounding={view.sounding} transpose={settings.transpose} />}
            </div>

            <aside className="min-w-0">
              <PracticePanel
                settings={settings}
                onChange={patch}
                onMode={onMode}
                measures={score.measures}
                currentMeasure={view.measureIndex}
                tracks={tracks}
                originalBpm={engine.tempo.initialBpm}
                effectiveBpm={effectiveBpm}
                status={status}
                onResetStats={() => engine.resetStats()}
                onSightReading={newSightReading}
                sightLevel={origin?.kind === 'generated' ? origin.level : undefined}
                preset={preset}
                onPreset={setPreset}
                loadState={loadState}
              />
            </aside>
          </div>

          <TransportBar
            view={view}
            measureCount={measureCount}
            bpm={effectiveBpm}
            loopOn={settings.loopOn}
            metronome={settings.metronome}
            onToggle={() => void togglePlay()}
            onStop={() => engine.stop()}
            onRestart={() => engine.seek(0)}
            onStep={(d) => engine.stepMeasure(d)}
            onSeekMeasure={seekMeasure}
            onToggleLoop={toggleLoop}
            onToggleMetronome={() => patch({ metronome: !settings.metronome })}
          />
        </>
      )}

      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={tr('Scores & import')} size="lg">
        <ScorePicker
          currentId={loaded?.id}
          recent={recent}
          busy={busy}
          onPickSample={pickSample}
          onImportFile={importFile}
          onOpenRecent={(r) => void open(() => loadRecentImport(r))}
          onForgetRecent={(id) => setRecent(forgetImport(id))}
        />
      </Modal>
    </div>
  );
}
