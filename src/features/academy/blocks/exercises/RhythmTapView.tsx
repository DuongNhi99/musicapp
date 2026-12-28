import { useCallback, useEffect, useRef, useState } from 'react';
import { Ear, Hand, Play, Square, Target } from 'lucide-react';
import type { RhythmTapBlock } from '@/data/courses';
import { DrumKit } from '@/services/audio/instruments/DrumKit';
import { ClickVoice } from '@/services/audio/ClickVoice';
import { audioEngine } from '@/services/audio/AudioEngine';
import { useAudio } from '@/stores/audioStore';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { useHasKeyboard } from '@/hooks/useMediaQuery';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/display';
import { scoreTaps, type RhythmScore } from '@/features/practice/rhythm';
import { eventToHeardAudioTime } from '@/features/practice/timing';
import { cn } from '@/utils/cn';
import { BlockShell } from '../BlockShell';
import { Feedback } from './ExerciseBits';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

type Phase = 'idle' | 'demo' | 'countin' | 'playing' | 'done';

/**
 * Tap a rhythm in time with a click. Taps are mapped onto the audio clock
 * (output-latency compensated, with the Practice Lab's per-device calibration)
 * and scored against the exact onset times — the same scorer as the Rhythm
 * Trainer. In Challenge mode the written pattern is hidden: listen and play.
 */
export function RhythmTapView({ block, challenge = false, onResult }: { block: RhythmTapBlock; challenge?: boolean; onResult?: (r: { score: number; seconds?: number }) => void }) {
  const hasKeyboard = useHasKeyboard();
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const bars = block.bars ?? 2;
  const windowMs = block.windowMs ?? 100;
  const voice = block.voice ?? 'snare';
  const [phase, setPhase] = useState<Phase>('idle');
  const [score, setScore] = useState<RhythmScore | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const kitRef = useRef<DrumKit | null>(null);
  const clickRef = useRef<ClickVoice | null>(null);
  const runRef = useRef<{ start: number; end: number; first: number; targets: number[]; taps: number[] } | null>(null);
  const timers = useRef<number[]>([]);
  const beat = 60 / block.bpm;

  useEffect(() => {
    kitRef.current = new DrumKit();
    clickRef.current = new ClickVoice('woodblock');
    const t = timers.current;
    return () => {
      t.forEach((x) => window.clearTimeout(x));
      kitRef.current?.dispose();
      clickRef.current?.dispose();
    };
  }, []);

  const later = (sec: number, fn: () => void) => timers.current.push(window.setTimeout(fn, Math.max(0, sec * 1000)));
  const stopAll = () => {
    timers.current.forEach((x) => window.clearTimeout(x));
    timers.current = [];
  };

  /** schedule count-in + click track on the audio clock; returns the downbeat time */
  const scheduleClicks = (totalBars: number) => {
    const t0 = audioEngine.now() + 0.15;
    for (let b = 0; b < (totalBars + 1) * 4; b++) clickRef.current?.click(t0 + b * beat, b % 4 === 0 ? 'accent' : 'beat');
    return t0 + 4 * beat;
  };

  const demo = async () => {
    await ensureStarted();
    stopAll();
    const first = scheduleClicks(1);
    block.onsets.forEach((o) => kitRef.current?.trigger(voice, 0.9, first + o * beat));
    setPhase('demo');
    later(first + 4 * beat - audioEngine.now() + 0.1, () => setPhase('idle'));
  };

  const start = async () => {
    await ensureStarted();
    stopAll();
    const first = scheduleClicks(bars);
    const targets: number[] = [];
    for (let b = 0; b < bars; b++) block.onsets.forEach((o) => targets.push(first + (b * 4 + o) * beat));
    const end = first + bars * 4 * beat;
    runRef.current = { start: first - 4 * beat, end, first, targets, taps: [] };
    setTaps([]);
    setScore(null);
    setPhase('countin');
    later(first - audioEngine.now(), () => setPhase('playing'));
    later(end - audioEngine.now() + 0.3, finish);
  };

  const finish = () => {
    const r = runRef.current;
    if (!r) return;
    const s = scoreTaps(r.targets, r.taps, windowMs);
    setScore(s);
    setPhase('done');
    // extra taps cost half a note each so random tapping can't score well
    const value = Math.max(0, (s.hits - 0.5 * s.extraTaps) / Math.max(1, r.targets.length));
    onResult?.({ score: value });
  };

  const tap = useCallback(
    (timeStamp: number) => {
      const r = runRef.current;
      if (!r || (phase !== 'countin' && phase !== 'playing')) return;
      kitRef.current?.trigger(voice, 0.8);
      const t = eventToHeardAudioTime(timeStamp);
      if (t < r.first - 0.4 || t > r.end + 0.3) return;
      r.taps.push(t);
      setTaps([...r.taps]);
      audioEngine.markActivity('rhythm');
    },
    [phase, voice],
  );

  const active = phase === 'countin' || phase === 'playing';
  useGlobalKeys({
    onDown: (e) => {
      if (!active) return;
      if (e.code === 'Space' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        tap(e.timeStamp);
      }
    },
  });

  const r = runRef.current;
  const total = bars * 4;
  const pos = (t: number) => (r ? ((t - r.first) / beat / total) * 100 : 0);

  return (
    <BlockShell title={block.title} kicker={challenge ? tr('Challenge · tap the rhythm') : tr('Tap the rhythm')} icon={<Target className="h-4 w-4" />}>
      {block.instructions && <p className="mb-3 text-sm text-muted">{block.instructions}</p>}
      {/* one bar of the pattern (hidden in challenge mode) */}
      {!challenge && (
        <div className="relative mb-3 h-14 rounded-lg border border-line bg-elevated" role="img" aria-label={tr('Pattern: hits on beats {notes}', { notes: block.onsets.map((o) => (o + 1).toString()).join(', ') })}>
          {[0, 1, 2, 3].map((b) => (
            <div key={b} className="absolute top-0 h-full border-l border-line-strong" style={{ left: `${(b / 4) * 100}%` }}>
              <span className="ml-1 font-mono text-3xs text-subtle">{b + 1}</span>
            </div>
          ))}
          {block.onsets.map((o, i) => (
            <span key={i} className="absolute bottom-2 h-5 w-5 rounded-full bg-amber" style={{ left: `calc(${(o / 4) * 100}% + 3px)` }} />
          ))}
        </div>
      )}
      {/* results timeline */}
      {r && (
        <div className="relative mb-3 h-12 overflow-hidden rounded-lg border border-line bg-surface" aria-hidden>
          {Array.from({ length: total }, (_, b) => (
            <div key={b} className={cn('absolute top-0 h-full border-l', b % 4 === 0 ? 'border-line-strong' : 'border-line')} style={{ left: `${(b / total) * 100}%` }} />
          ))}
          {r.targets.map((t, i) => (
            <span key={i} className={cn('absolute top-2 h-3 w-1.5 -translate-x-1/2 rounded-full', score ? (score.results[i].hit ? 'bg-green' : 'bg-red') : 'bg-amber')} style={{ left: `${pos(t)}%` }} />
          ))}
          {taps.map((t, i) => (
            <span key={i} className="absolute bottom-2 h-4 w-1 -translate-x-1/2 rounded-full bg-fg" style={{ left: `${pos(t)}%` }} />
          ))}
        </div>
      )}
      <button
        type="button"
        disabled={!active}
        onPointerDown={(e) => {
          e.preventDefault();
          tap(e.timeStamp);
        }}
        className={cn('touch-none-select flex h-32 w-full flex-col items-center justify-center rounded-xl border-2 text-sm font-bold', active ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated text-subtle')}
      >
        <Hand className="mb-1 h-6 w-6" />
        {phase === 'countin' ? tr('Count-in… get ready') : phase === 'playing' ? hasKeyboard ? tr('Tap here (or Space)') : tr('Tap here') : tr('Tap pad')}
      </button>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {active || phase === 'demo' ? (
          <Button
            variant="danger"
            icon={<Square className="h-4 w-4" />}
            onClick={() => {
              stopAll();
              setPhase('idle');
            }}
          >
            {tr('Stop')}
          </Button>
        ) : (
          <>
            <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={start}>
              {phase === 'done' ? tr('Try again') : tr('Start')}
            </Button>
            <Button icon={<Ear className="h-4 w-4" />} onClick={demo}>
              {tr('Listen')}
            </Button>
          </>
        )}
        <span className="text-xs text-muted">
          {!hasKeyboard ? tr('{bpm} BPM · 1-bar count-in · {bars} bars', { bpm: block.bpm, bars }) : trx('{bpm} BPM · 1-bar count-in · {bars} bars · {space} or {J}', { bpm: block.bpm, bars, space: <Kbd>Space</Kbd>, J: <Kbd>J</Kbd> })}
        </span>
      </div>
      {score && phase === 'done' && (
        <div className="mt-3">
          <Feedback tone={score.accuracy >= 0.8 && score.extraTaps <= 1 ? 'success' : 'info'}>
            {tr('{hits}/{count} hits within ±{windowMs} ms{extra} · average {offset} ms ({feel})', { hits: score.hits, count: score.results.length, windowMs, extra: score.extraTaps ? tr(' · {extraTaps} extra taps', { extraTaps: score.extraTaps }) : '', offset: `${score.meanOffsetMs >= 0 ? '+' : ''}${Math.round(score.meanOffsetMs)}`, feel: Math.abs(score.meanOffsetMs) < 15 ? tr('nicely centred') : score.meanOffsetMs < 0 ? tr('you rush a little') : tr('you drag a little') })}
          </Feedback>
        </div>
      )}
    </BlockShell>
  );
}
