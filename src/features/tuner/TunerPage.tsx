import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mic, MicOff, Volume2, CheckCircle2, Info } from 'lucide-react';
import { PitchTracker, MicError, type PitchReading } from '@/services/pitch/PitchTracker';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useInstrument } from '@/hooks/useInstrument';
import { useSettings } from '@/stores/settingsStore';
import { useAudio } from '@/stores/audioStore';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { PageHeader, Badge } from '@/components/ui/display';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { PermissionState } from '@/components/feedback/States';
import { freqToMidi, midiToFreq, midiToName, pretty } from '@/utils/music/notes';
import { tuningsFor, tuningMidi, TUNING_BY_ID, type StringInstrument } from '@/utils/music/tunings';
import { lyreStrings } from '@/utils/music/lyre';
import { useLyre } from '@/stores/lyreStore';
import { LyreSetupControls } from '@/features/instruments/lyre/LyreSetupControls';
import { cn } from '@/utils/cn';
import { TunerGauge } from './TunerGauge';
import { tr } from '@/i18n';

type TunerMode = 'chromatic' | 'guitar' | 'bass' | 'ukulele' | 'lyre' | 'violin';

const IN_TUNE = 5; // cents
const CLOSE = 15;

const MODE_TUNINGS: Record<Exclude<TunerMode, 'chromatic' | 'lyre'>, StringInstrument[]> = {
  guitar: ['guitar'],
  bass: ['bass', 'bass5'],
  ukulele: ['ukulele'],
  violin: ['violin'],
};

const CHROMATIC_TARGETS = (() => {
  const out: { value: string; label: string }[] = [{ value: 'auto', label: tr('Auto (nearest note)') }];
  for (let m = 28; m <= 88; m++) out.push({ value: String(m), label: pretty(midiToName(m)) });
  return out;
})();

export default function TunerPage() {
  usePracticeActivity('tuner');
  const referencePitch = useSettings((s) => s.referencePitch);
  const setSetting = useSettings((s) => s.set);
  const preferFlats = useSettings((s) => s.preferFlats);
  const ensureStarted = useAudio((s) => s.ensureStarted);

  // deep links from the studios: /tuner?mode=lyre, /tuner?mode=violin
  const [params] = useSearchParams();
  const [mode, setMode] = useState<TunerMode>(() => {
    const linked = params.get('mode');
    return linked === 'lyre' || linked === 'violin' ? linked : (localStorage.getItem('musora-tuner-mode') as TunerMode) || 'guitar';
  });
  const { size: lyreSize, tunedTo: lyreKey } = useLyre();
  const [tuningId, setTuningId] = useState<string>(() => localStorage.getItem('musora-tuner-tuning') || 'guitar-standard');
  const [targetIdx, setTargetIdx] = useState<number | 'auto'>('auto');
  const [chromaticTarget, setChromaticTarget] = useState('auto');
  const [sensitivity, setSensitivity] = useState(0.6);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<MicError | null>(null);
  const [reading, setReading] = useState<PitchReading>({ freq: null, clarity: 0, level: 0 });
  const [tunedStrings, setTunedStrings] = useState<Set<number>>(new Set());
  const trackerRef = useRef<PitchTracker | null>(null);
  const inTuneSince = useRef<{ idx: number; t: number } | null>(null);
  const { instrument: refTone } = useInstrument(mode === 'bass' ? 'bass-guitar' : mode === 'ukulele' || mode === 'lyre' ? mode : 'nylon-guitar');

  // keep tuning consistent with mode
  const tuningOptions = mode === 'chromatic' || mode === 'lyre' ? [] : MODE_TUNINGS[mode].flatMap((g) => tuningsFor(g));
  useEffect(() => {
    if (tuningOptions.length && !tuningOptions.some((t) => t.id === tuningId)) setTuningId(tuningOptions[0].id);
    localStorage.setItem('musora-tuner-mode', mode);
    setTargetIdx('auto');
    setTunedStrings(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  useEffect(() => {
    localStorage.setItem('musora-tuner-tuning', tuningId);
  }, [tuningId]);
  // other strings: a locked target or tick from the previous set would be wrong
  useEffect(() => {
    setTargetIdx('auto');
    setTunedStrings(new Set());
  }, [tuningId, lyreSize, lyreKey]);

  const tuning = mode !== 'chromatic' && mode !== 'lyre' ? TUNING_BY_ID[tuningId] : undefined;
  const lyre = useMemo(() => (mode === 'lyre' ? lyreStrings(lyreSize, lyreKey) : null), [mode, lyreSize, lyreKey]);
  const stringMidis = useMemo(() => (lyre ? lyre.map((s) => s.midi) : tuning ? tuningMidi(tuning) : []), [lyre, tuning]);
  /** lyre strings keep the spelling of the key they are tuned to (B♭, not A♯) */
  const stringName = (i: number, octave = true) => (lyre ? (octave ? lyre[i].name : lyre[i].name.replace(/\d+$/, '')) : midiToName(stringMidis[i], preferFlats, octave));

  useEffect(() => {
    const t = new PitchTracker(setReading);
    trackerRef.current = t;
    return () => {
      t.stop();
      trackerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (trackerRef.current) trackerRef.current.sensitivity = sensitivity;
  }, [sensitivity]);

  const start = async () => {
    setError(null);
    setStarting(true);
    try {
      await ensureStarted();
      await trackerRef.current?.start();
      setRunning(true);
    } catch (e) {
      setError(e instanceof MicError ? e : new MicError('unknown', (e as Error).message));
    } finally {
      setStarting(false);
    }
  };

  const stop = () => {
    trackerRef.current?.stop();
    setRunning(false);
    setReading({ freq: null, clarity: 0, level: 0 });
  };

  // ---- derive note / target / cents ----
  const detectedMidiFloat = reading.freq ? freqToMidi(reading.freq, referencePitch) : null;
  const detectedMidi = detectedMidiFloat !== null ? Math.round(detectedMidiFloat) : null;

  let targetMidi: number | null = null;
  let activeString: number | null = null;
  if (mode === 'chromatic') {
    targetMidi = chromaticTarget === 'auto' ? detectedMidi : Number(chromaticTarget);
  } else if (stringMidis.length) {
    if (targetIdx !== 'auto') {
      activeString = targetIdx;
    } else if (detectedMidiFloat !== null) {
      // nearest string to the detected pitch
      let best = 0;
      stringMidis.forEach((m, i) => {
        if (Math.abs(m - detectedMidiFloat) < Math.abs(stringMidis[best] - detectedMidiFloat)) best = i;
      });
      activeString = best;
    }
    targetMidi = activeString !== null ? stringMidis[activeString] : null;
  }

  const cents = reading.freq && targetMidi !== null ? 1200 * Math.log2(reading.freq / midiToFreq(targetMidi, referencePitch)) : null;
  const centsClamped = cents === null ? null : Math.max(-50, Math.min(50, cents));
  const farOff = cents !== null && Math.abs(cents) > 50;
  const status: 'idle' | 'in' | 'close' | 'off' = cents === null ? 'idle' : Math.abs(cents) <= IN_TUNE ? 'in' : Math.abs(cents) <= CLOSE ? 'close' : 'off';

  // mark activity and per-string "tuned" ticks (held in tune ≥ 1 s)
  useEffect(() => {
    if (reading.freq) practiceTracker.markActivity();
    if (status === 'in' && activeString !== null) {
      const now = performance.now();
      if (!inTuneSince.current || inTuneSince.current.idx !== activeString) inTuneSince.current = { idx: activeString, t: now };
      else if (now - inTuneSince.current.t > 1000 && !tunedStrings.has(activeString)) setTunedStrings((s) => new Set(s).add(activeString!));
    } else inTuneSince.current = null;
  }, [reading, status, activeString, tunedStrings]);

  const playReference = async (midi: number) => {
    await ensureStarted();
    // reference tones respect the calibration pitch via detune of the A4 reference
    const offsetSemis = 12 * Math.log2(referencePitch / 440);
    refTone?.playNote(midi + offsetSemis, 2.5, undefined, 0.85);
  };

  const noteName = detectedMidi !== null ? midiToName(detectedMidi, preferFlats, false) : null;
  const octave = detectedMidi !== null ? Math.floor(detectedMidi / 12) - 1 : null;

  return (
    <div>
      <PageHeader
        toolFirst
        title={tr('Smart Tuner')}
        subtitle={tr('Chromatic pitch detection from your microphone. Instrument modes pick the nearest string automatically.')}
        icon={<Mic className="h-5 w-5" />}
        actions={
          running ? (
            <Button variant="danger" icon={<MicOff className="h-4 w-4" />} onClick={stop}>
              {tr('Stop')}
            </Button>
          ) : (
            <Button variant="primary" icon={<Mic className="h-4 w-4" />} onClick={start} disabled={starting}>
              {starting ? tr('Starting…') : tr('Start tuner')}
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-4">
          <PermissionState
            title={
              error.kind === 'denied'
                ? tr('Microphone access blocked')
                : error.kind === 'no-device'
                  ? tr('No microphone found')
                  : error.kind === 'in-use'
                    ? tr('Microphone unavailable')
                    : error.kind === 'insecure'
                      ? tr('Secure connection required')
                      : tr('Microphone could not start')
            }
            description={
              error.kind === 'denied' ? (
                <>{tr("Allow microphone access for this site in your browser's address-bar permissions, then try again. Audio is analysed on your device and never recorded or uploaded.")}</>
              ) : error.kind === 'no-device' ? (
                <>{tr('Connect a microphone or headset and try again. You can still tune by ear with the reference tones below.')}</>
              ) : (
                error.message
              )
            }
            action={
              <Button variant="primary" onClick={start}>
                {tr('Try again')}
              </Button>
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="card flex flex-col items-center p-4 sm:p-6">
          <div className="mb-2 flex w-full items-center justify-between">
            <Badge tone={running ? 'green' : 'neutral'}>{running ? tr('Listening') : tr('Mic off')}</Badge>
            <Badge>{tr('Chromatic · A4 = {referencePitch} Hz', { referencePitch })}</Badge>
          </div>
          <TunerGauge cents={centsClamped} status={status} />
          <div className="-mt-6 flex flex-col items-center" aria-live="polite" aria-atomic="true">
            <div className="flex items-start">
              <span className={cn('text-7xl font-extrabold leading-none tabular sm:text-8xl', status === 'in' ? 'text-green' : status === 'idle' ? 'text-subtle' : 'text-fg')}>{noteName ? pretty(noteName) : '–'}</span>
              {octave !== null && <span className="ml-1 mt-2 font-mono text-2xl font-bold text-muted">{octave}</span>}
            </div>
            <div className="mt-3 flex items-center gap-4 font-mono text-sm tabular">
              <span>
                <span className="text-subtle">Hz </span>
                {reading.freq ? reading.freq.toFixed(1) : '—'}
              </span>
              <span>
                <span className="text-subtle">{tr('cents')} </span>
                {cents !== null ? `${cents > 0 ? '+' : ''}${cents.toFixed(0)}` : '—'}
              </span>
              <span>
                <span className="text-subtle">{tr('target')} </span>
                {targetMidi !== null ? pretty(activeString !== null ? stringName(activeString) : midiToName(targetMidi, preferFlats)) : '—'}
              </span>
            </div>
            <p className={cn('mt-3 h-6 text-sm font-bold', status === 'in' ? 'text-green' : status === 'close' ? 'text-amber' : 'text-red')}>
              {!running ? '' : status === 'idle' ? <span className="font-medium text-muted">{tr('Play a single note…')}</span> : farOff ? (cents! > 0 ? tr('Far too sharp — tune down') : tr('Far too flat — tune up')) : status === 'in' ? tr('In tune') : cents! > 0 ? tr('Sharp — tune down') : tr('Flat — tune up')}
            </p>
          </div>
          {/* input meter */}
          <div className="mt-3 w-full max-w-xs" aria-hidden>
            <div className="h-1.5 overflow-hidden rounded-full bg-elevated-2">
              <div className="h-full bg-blue transition-[width] duration-75" style={{ width: `${Math.min(100, reading.level * 400)}%` }} />
            </div>
            <p className="mt-1 text-center text-3xs uppercase tracking-wider text-subtle">{tr('Input level')}</p>
          </div>

          {stringMidis.length > 0 && (
            <div className="mt-3 w-full sm:mt-5">
              <div className="mb-2 flex items-center justify-between text-xs text-muted">
                <span>{targetIdx === 'auto' ? tr('Auto-detecting string') : tr('Manual string target')}</span>
                <button type="button" className={cn('-my-2 -mr-2 min-h-tap-sm px-3 text-sm font-semibold', targetIdx === 'auto' ? 'text-amber' : 'hover:text-fg')} onClick={() => setTargetIdx('auto')}>
                  {tr('Auto')}
                </button>
              </div>
              <div className={cn('grid gap-2', lyre && 'grid-cols-5 sm:grid-cols-8')} style={lyre ? undefined : { gridTemplateColumns: `repeat(${stringMidis.length}, minmax(0, 1fr))` }}>
                {stringMidis.map((m, i) => {
                  const isActive = activeString === i;
                  const done = tunedStrings.has(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setTargetIdx(i);
                        void playReference(m);
                      }}
                      aria-pressed={targetIdx === i}
                      className={cn(
                        'relative flex min-h-16 flex-col items-center justify-center rounded-xl border py-2 transition-colors',
                        isActive ? (status === 'in' ? 'border-green bg-green-soft' : 'border-amber bg-amber-soft') : 'border-line bg-elevated hover:border-line-strong',
                        targetIdx === i && 'ring-2 ring-blue/60',
                      )}
                    >
                      {done && <CheckCircle2 className="absolute right-1 top-1 h-3.5 w-3.5 text-green" />}
                      <span className="text-xl font-extrabold">{pretty(stringName(i, false))}{lyre && <span className="ml-px font-mono text-xs font-bold text-muted">{Math.floor(m / 12) - 1}</span>}</span>
                      <span className="font-mono text-3xs text-muted">{midiToFreq(m, referencePitch).toFixed(1)}</span>
                      <span className="sr-only">{tr(' Hz — {value} ({string}){value2}. Target it and hear the reference.', { value: lyre ? tr('string {i} from the lowest', { i: i + 1 }) : tr('string {count}', { count: stringMidis.length - i }), string: stringName(i), value2: done ? tr(', tuned') : '' })}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-subtle">{tr('Tap a string to lock the target and hear its reference tone. A tick appears after holding it in tune for a second.')}{lyre && tr(' Lyre strings are only a step or less apart, so lock the target when a string is far out — Auto would pick its neighbour.')}{mode === 'violin' && tr(' Tune the A first. Use the pegs when a string is far out and the fine tuners for the rest.')}</p>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <Panel title={tr('Mode')}>
            <Segmented
              label={tr('Tuner mode')}
              value={mode}
              onChange={setMode}
              fullWidth
              size="sm"
              options={[
                { value: 'chromatic', label: tr('Chromatic') },
                { value: 'guitar', label: tr('Guitar') },
                { value: 'bass', label: tr('Bass') },
                { value: 'ukulele', label: tr('Ukulele') },
                { value: 'lyre', label: tr('Lyre') },
                { value: 'violin', label: tr('Violin') },
              ]}
              columns={3}
            />
            <div className="mt-3">
              {mode === 'chromatic' ? (
                <Select label={tr('Target note')} value={chromaticTarget} onChange={setChromaticTarget} options={CHROMATIC_TARGETS} />
              ) : mode === 'lyre' ? (
                <LyreSetupControls />
              ) : (
                <Select label={tr('Tuning preset')} value={tuningId} onChange={setTuningId} options={tuningOptions.map((t) => ({ value: t.id, label: t.name }))} />
              )}
            </div>
            {mode === 'chromatic' && chromaticTarget !== 'auto' && (
              <Button className="mt-2 w-full" icon={<Volume2 className="h-4 w-4" />} onClick={() => playReference(Number(chromaticTarget))}>
                {tr('Play reference {note}', { note: pretty(midiToName(Number(chromaticTarget), preferFlats)) })}
              </Button>
            )}
          </Panel>
          <Panel title={tr('Calibration')}>
            <div className="space-y-3">
              <Slider label={tr('Reference A4')} value={referencePitch} min={415} max={466} onChange={(v) => setSetting('referencePitch', v)} format={(v) => `${v} Hz`} />
              <div className="flex flex-wrap gap-1.5">
                {[432, 440, 442, 415].map((hz) => (
                  <Button key={hz} size="sm" variant={referencePitch === hz ? 'primary' : 'secondary'} onClick={() => setSetting('referencePitch', hz)}>
                    {hz}
                  </Button>
                ))}
              </div>
              <Slider label={tr('Sensitivity')} value={sensitivity} min={0} max={1} step={0.05} onChange={setSensitivity} format={(v) => `${Math.round(v * 100)}%`} />
              <p className="text-xs text-muted">{tr('Lower sensitivity in noisy rooms; raise it for quiet instruments.')}</p>
            </div>
          </Panel>
          <div className="flex gap-2 rounded-xl border border-line bg-surface p-3 text-xs text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue" />
            <p>
              {tr('This is a chromatic tuner: it detects the nearest semitone to a single sustained note. Pluck one string at a time and let it ring, or bow it steadily. Audio is processed locally and never recorded. Requires microphone permission. In-tune threshold ±{IN_TUNE} cents.', { IN_TUNE })}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

