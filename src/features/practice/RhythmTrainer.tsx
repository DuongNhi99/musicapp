import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Play, Square, Ear, Hand, Gauge, Target } from 'lucide-react';
import { Metronome, TIME_SIGNATURES } from '@/services/audio/Metronome';
import { ClickVoice } from '@/services/audio/ClickVoice';
import { audioEngine } from '@/services/audio/AudioEngine';
import { db, localDay } from '@/services/storage/db';
import { useAudio } from '@/stores/audioStore';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Select, Slider } from '@/components/ui/controls';
import { Badge, Kbd, Stat } from '@/components/ui/display';
import { toast } from '@/components/feedback/toast';
import { cn } from '@/utils/cn';
import { formatRelative } from '@/utils/format';
import { RHYTHM_EXERCISES, scoreTaps, targetTimes, type RhythmScore } from './rhythm';
import { eventToHeardAudioTime, getTapCalibrationMs, setTapCalibrationMs } from './timing';

type Phase = 'idle' | 'listening' | 'countin' | 'playing' | 'done' | 'calibrating';
const BARS = 2;

export function RhythmTrainer() {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [exId, setExId] = useState(RHYTHM_EXERCISES[0].id);
  const ex = RHYTHM_EXERCISES.find((e) => e.id === exId)!;
  const [bpm, setBpm] = useState(ex.suggestedBpm);
  const [phase, setPhase] = useState<Phase>('idle');
  const [score, setScore] = useState<RhythmScore | null>(null);
  const [liveTaps, setLiveTaps] = useState<number[]>([]);
  const [progress, setProgress] = useState(0);
  const [calibration, setCalibration] = useState(getTapCalibrationMs());
  const metRef = useRef<Metronome | null>(null);
  const cueRef = useRef<ClickVoice | null>(null);
  const runRef = useRef<{ start: number; end: number; targets: number[]; taps: number[] } | null>(null);
  const timers = useRef<number[]>([]);
  const history = useLiveQuery(() => db.rhythmResults.orderBy('createdAt').reverse().limit(8).toArray(), []);

  useEffect(() => setBpm(ex.suggestedBpm), [ex]);

  useEffect(() => {
    const m = new Metronome({ bpm, timeSig: TIME_SIGNATURES[2], subdivision: 1, accentFirst: true, countInBars: 1, sound: 'woodblock' });
    const cue = new ClickVoice('hihat');
    metRef.current = m;
    cueRef.current = cue;
    return () => {
      m.dispose();
      cue.dispose();
      timers.current.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // progress bar driven by the audio clock (visual only)
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'countin' && phase !== 'calibrating') return;
    let raf = 0;
    const loop = () => {
      const r = runRef.current;
      if (r) setProgress(Math.max(0, Math.min(1, (audioEngine.now() - r.start) / (r.end - r.start))));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const stopAll = useCallback(() => {
    metRef.current?.stop();
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  const later = (sec: number, fn: () => void) => {
    // UI state change only; audio is already scheduled on the audio clock
    timers.current.push(window.setTimeout(fn, Math.max(0, sec * 1000)));
  };

  /** Play the pattern once so the student hears it (cue sound over the click). */
  const listen = async () => {
    await ensureStarted();
    stopAll();
    const m = metRef.current!;
    m.update({ bpm, countInBars: 1 });
    const at = audioEngine.now() + 0.1;
    m.start(at);
    const start = m.startTime;
    targetTimes(ex, bpm, start, 1).forEach((t) => cueRef.current!.click(t, 'accent'));
    setPhase('listening');
    later(start + (4 * 60) / bpm - audioEngine.now() + 0.05, () => {
      m.stop();
      setPhase('idle');
    });
  };

  const begin = async (mode: 'test' | 'calibrate') => {
    await ensureStarted();
    stopAll();
    const m = metRef.current!;
    const useBpm = mode === 'calibrate' ? 90 : bpm;
    m.update({ bpm: useBpm, countInBars: 1 });
    m.start(audioEngine.now() + 0.15);
    const start = m.startTime;
    const bars = mode === 'calibrate' ? 2 : BARS;
    const targets = mode === 'calibrate' ? targetTimes(RHYTHM_EXERCISES[0], useBpm, start, bars) : targetTimes(ex, useBpm, start, bars);
    const end = start + (bars * 4 * 60) / useBpm;
    runRef.current = { start: start - (4 * 60) / useBpm, end, targets, taps: [] };
    setScore(null);
    setLiveTaps([]);
    setPhase(mode === 'calibrate' ? 'calibrating' : 'countin');
    if (mode === 'test') later(start - audioEngine.now(), () => setPhase('playing'));
    later(end - audioEngine.now() + 0.25, () => finish(mode));
  };

  const finish = (mode: 'test' | 'calibrate') => {
    metRef.current?.stop();
    const r = runRef.current;
    if (!r) return;
    if (mode === 'calibrate') {
      // calibration ignores the current offset: measure raw offset and store it
      const raw = r.taps.map((t) => t + getTapCalibrationMs() / 1000);
      const s = scoreTaps(r.targets, raw, 250);
      if (s.hits >= 4) {
        const offsets = s.results.filter((x) => x.hit).map((x) => x.offsetMs!).sort((a, b) => a - b);
        const median = offsets[Math.floor(offsets.length / 2)];
        setTapCalibrationMs(median);
        setCalibration(Math.round(median));
        toast.success('Calibrated', `Your device's tap latency is about ${Math.round(median)} ms; it will be compensated.`);
      } else {
        toast.warning('Not enough taps', 'Tap along with each click for both bars, then try again.');
      }
      setPhase('idle');
      return;
    }
    const s = scoreTaps(r.targets, r.taps, ex.windowMs);
    setScore(s);
    setPhase('done');
    void db.rhythmResults.add({ exerciseId: ex.id, bpm, accuracy: s.accuracy, meanOffsetMs: s.meanOffsetMs, hits: s.hits, misses: s.misses, day: localDay(), createdAt: Date.now() });
  };

  const registerTap = useCallback((timeStamp: number) => {
    const r = runRef.current;
    if (!r) return;
    const t = eventToHeardAudioTime(timeStamp);
    if (t < r.start || t > r.end + 0.3) return;
    r.taps.push(t);
    setLiveTaps([...r.taps]);
    audioEngine.markActivity('rhythm');
  }, []);

  const active = phase === 'countin' || phase === 'playing' || phase === 'calibrating';

  useGlobalKeys({
    onDown: (e) => {
      if (e.code === 'Space' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (active) registerTap(e.timeStamp);
      }
    },
  });

  // timeline geometry: 1 bar count-in + BARS bars
  const totalBeats = (1 + BARS) * 4;
  const r = runRef.current;
  const beatDur = 60 / (phase === 'calibrating' ? 90 : bpm);
  const posOf = (t: number) => (r ? ((t - r.start) / beatDur / totalBeats) * 100 : 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Badge tone="amber">Level {ex.level}</Badge>
          <h2 className="text-lg font-bold">{ex.name}</h2>
          <span className="text-sm text-muted">{ex.description}</span>
        </div>
        {/* pattern preview: one bar of 16 sixteenth slots with exact onset placement */}
        <div className="relative mb-2 h-14 rounded-xl border border-line bg-elevated" aria-label={`Pattern: claps on beats ${ex.onsets.map((o) => (o + 1).toFixed(2).replace(/\.00$/, '')).join(', ')}`} role="img">
          {[0, 1, 2, 3].map((b) => (
            <div key={b} className="absolute top-0 h-full border-l border-line-strong" style={{ left: `${(b / 4) * 100}%` }}>
              <span className="ml-1 font-mono text-[10px] text-subtle">{b + 1}</span>
            </div>
          ))}
          {ex.onsets.map((o, i) => (
            <span key={i} className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber" style={{ left: `${(o / 4) * 100 + 1.5}%` }} />
          ))}
        </div>
        <p className="mb-4 text-xs text-subtle">One bar shown. You'll hear a 1-bar count-in, then play the pattern for {BARS} bars.</p>

        {/* live timeline */}
        <div className="relative mb-4 h-24 overflow-hidden rounded-xl border border-line bg-surface" aria-hidden>
          {Array.from({ length: totalBeats }, (_, b) => (
            <div key={b} className={cn('absolute top-0 h-full border-l', b % 4 === 0 ? 'border-line-strong' : 'border-line')} style={{ left: `${(b / totalBeats) * 100}%` }} />
          ))}
          <div className="absolute inset-y-0 left-0 bg-blue-soft" style={{ width: `${(4 / totalBeats) * 100}%` }}>
            <span className="ml-1 text-[10px] font-bold uppercase text-blue">count-in</span>
          </div>
          {r?.targets.map((t, i) => {
            const res = score?.results[i];
            return <span key={i} className={cn('absolute top-5 h-4 w-1.5 -translate-x-1/2 rounded-full', res ? (res.hit ? 'bg-green' : 'bg-red') : 'bg-amber')} style={{ left: `${posOf(t)}%` }} />;
          })}
          {liveTaps.map((t, i) => (
            <span key={i} className="absolute bottom-4 h-5 w-1 -translate-x-1/2 rounded-full bg-fg" style={{ left: `${posOf(t)}%` }} />
          ))}
          {active && <span className="absolute inset-y-0 w-0.5 bg-blue" style={{ left: `${progress * 100}%` }} />}
          <span className="absolute bottom-0.5 right-1 text-[10px] text-subtle">amber = target · white = your taps</span>
        </div>

        <button
          type="button"
          disabled={!active}
          onPointerDown={(e) => {
            e.preventDefault();
            registerTap(e.timeStamp);
          }}
          className={cn('touch-none-select flex h-28 w-full flex-col items-center justify-center rounded-2xl border-2 text-lg font-bold transition-colors active:scale-[0.99]', active ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated text-subtle')}
        >
          <Hand className="mb-1 h-7 w-7" />
          {phase === 'countin' ? 'Get ready…' : phase === 'playing' ? 'Tap here (or Space)' : phase === 'calibrating' ? 'Tap with every click' : 'Tap pad'}
        </button>

        <div className="mt-4 flex flex-wrap gap-2">
          {active || phase === 'listening' ? (
            <Button
              variant="danger"
              icon={<Square className="h-4 w-4" />}
              onClick={() => {
                stopAll();
                setPhase('idle');
              }}
            >
              Stop
            </Button>
          ) : (
            <>
              <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={() => begin('test')}>
                Start exercise
              </Button>
              <Button icon={<Ear className="h-4 w-4" />} onClick={listen}>
                Listen first
              </Button>
            </>
          )}
        </div>

        {score && phase === 'done' && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
            <Stat label="Accuracy" value={`${Math.round(score.accuracy * 100)}%`} icon={<Target className="h-3.5 w-3.5" />} />
            <Stat label="Hits" value={`${score.hits}/${score.results.length}`} hint={score.extraTaps ? `${score.extraTaps} extra taps` : 'no extra taps'} />
            <Stat label="Avg timing" value={`${score.meanOffsetMs > 0 ? '+' : ''}${Math.round(score.meanOffsetMs)} ms`} hint={Math.abs(score.meanOffsetMs) < 10 ? 'centered' : score.meanOffsetMs < 0 ? 'you rush (early)' : 'you drag (late)'} />
            <Stat label="Avg error" value={`${Math.round(score.meanAbsOffsetMs)} ms`} hint={`window ±${ex.windowMs} ms`} />
          </div>
        )}
      </div>

      <div className="space-y-4">
        <Panel title="Exercise">
          <div className="space-y-3">
            <Select label="Pattern" value={exId} onChange={setExId} options={RHYTHM_EXERCISES.map((e) => ({ value: e.id, label: `L${e.level} · ${e.name}` }))} />
            <Slider label="Tempo" value={bpm} min={40} max={160} onChange={setBpm} format={(v) => `${v} BPM`} disabled={active} />
            <p className="text-xs text-muted">
              Timing is measured against the audio clock with output-latency compensation. Tap with <Kbd>Space</Kbd>, <Kbd>J</Kbd>, or the pad.
            </p>
          </div>
        </Panel>
        <Panel title="Latency calibration" action={<Gauge className="h-4 w-4 text-subtle" />}>
          <p className="text-sm text-muted">
            Current offset: <span className="font-mono text-fg">{calibration} ms</span>. Bluetooth headphones and some devices add delay — calibrate by tapping along with 8 clicks.
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={() => begin('calibrate')} disabled={active}>
              Calibrate
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTapCalibrationMs(0);
                setCalibration(0);
              }}
            >
              Reset
            </Button>
          </div>
        </Panel>
        <Panel title="Recent results">
          {!history?.length ? (
            <p className="text-sm text-muted">No attempts yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{RHYTHM_EXERCISES.find((e) => e.id === h.exerciseId)?.name ?? h.exerciseId}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">
                    {Math.round(h.accuracy * 100)}% · {h.bpm} BPM · {formatRelative(h.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
