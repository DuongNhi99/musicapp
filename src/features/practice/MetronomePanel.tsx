import { useEffect, useRef, useState } from 'react';
import { Play, Square, Hand, Minus, Plus, TrendingUp } from 'lucide-react';
import { Metronome, TapTempo, TIME_SIGNATURES, SUBDIVISIONS, type Subdivision } from '@/services/audio/Metronome';
import { CLICK_SOUNDS, type ClickSound } from '@/services/audio/ClickVoice';
import { gainToDb } from '@/services/audio/AudioEngine';
import { useAudio } from '@/stores/audioStore';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { Kbd } from '@/components/ui/display';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

interface Saved {
  bpm: number;
  ts: string;
  sub: Subdivision;
  accent: boolean;
  sound: ClickSound;
  vol: number;
  countIn: number;
}

const DEFAULTS: Saved = { bpm: 90, ts: '4/4', sub: 1, accent: true, sound: 'woodblock', vol: 0.8, countIn: 0 };

const TEMPO_NAMES: [number, string][] = [
  [40, 'Grave'],
  [60, 'Largo'],
  [66, 'Adagio'],
  [76, 'Andante'],
  [108, 'Moderato'],
  [120, 'Allegro'],
  [168, 'Presto'],
  [200, 'Prestissimo'],
];
const tempoName = (bpm: number) => [...TEMPO_NAMES].reverse().find(([b]) => bpm >= b)?.[1] ?? 'Larghissimo';

export function MetronomePanel({ onRunningChange }: { onRunningChange?: (running: boolean) => void }) {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [s, setS] = useState<Saved>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('musora-metronome') || '{}') };
    } catch {
      return DEFAULTS;
    }
  });
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState<{ beat: number; bar: number; countIn: boolean; key: number } | null>(null);
  const [liveBpm, setLiveBpm] = useState(s.bpm);
  const [rampOn, setRampOn] = useState(false);
  const [ramp, setRamp] = useState({ step: 5, everyBars: 4, target: 140 });
  const metRef = useRef<Metronome | null>(null);
  const tapRef = useRef(new TapTempo());
  const ts = TIME_SIGNATURES.find((t) => t.id === s.ts) ?? TIME_SIGNATURES[2];

  useEffect(() => {
    localStorage.setItem('musora-metronome', JSON.stringify(s));
  }, [s]);

  useEffect(() => {
    const m = new Metronome({ bpm: s.bpm, timeSig: ts, subdivision: s.sub, accentFirst: s.accent, countInBars: s.countIn, sound: s.sound });
    metRef.current = m;
    const off = m.onBeat((e) => {
      if (e.sub === 0) setBeat((b) => ({ beat: e.beat, bar: e.bar, countIn: e.isCountIn, key: (b?.key ?? 0) + 1 }));
      setLiveBpm(e.bpm);
    });
    return () => {
      off();
      m.dispose();
      metRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // while the speed trainer is ramping, don't reset its current tempo on unrelated changes
    const keepRampTempo = running && rampOn;
    metRef.current?.update({ ...(keepRampTempo ? {} : { bpm: s.bpm }), timeSig: ts, subdivision: s.sub, accentFirst: s.accent, countInBars: s.countIn, sound: s.sound, ramp: rampOn ? ramp : undefined });
    metRef.current?.click.setVolume(gainToDb(s.vol));
    if (!running) setLiveBpm(s.bpm);
  }, [s, ts, rampOn, ramp, running]);

  useEffect(() => onRunningChange?.(running), [running, onRunningChange]);

  const toggle = async () => {
    const m = metRef.current;
    if (!m) return;
    if (m.running) {
      m.stop();
      setRunning(false);
      setBeat(null);
      if (rampOn) setS((p) => ({ ...p, bpm: s.bpm }));
      return;
    }
    await ensureStarted();
    m.update({ bpm: s.bpm });
    m.start();
    setRunning(true);
  };

  const setBpm = (bpm: number) => setS((p) => ({ ...p, bpm: Math.max(30, Math.min(300, Math.round(bpm))) }));

  const tap = () => {
    const bpm = tapRef.current.tap();
    if (bpm) setBpm(bpm);
  };

  useGlobalKeys({
    onDown: (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        void toggle();
      } else if (e.key.toLowerCase() === 't') tap();
      else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setBpm(s.bpm + 1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setBpm(s.bpm - 1);
      }
    },
  });

  const shownBpm = running ? liveBpm : s.bpm;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="card flex flex-col items-center p-5 sm:p-8">
        {/* beat lights */}
        <div className="mb-6 flex flex-wrap justify-center gap-2 sm:gap-3" aria-hidden>
          {Array.from({ length: ts.beats }, (_, i) => {
            const on = beat?.beat === i;
            const accent = i === 0 && s.accent;
            const group = ts.groups.includes(i);
            return (
              <span key={`${i}-${on ? beat?.key : 'x'}`} className="relative grid h-10 w-10 place-items-center sm:h-12 sm:w-12">
                <span className={cn('h-full w-full rounded-full border-2 transition-colors duration-75', on ? (beat?.countIn ? 'border-blue bg-blue' : accent ? 'border-amber bg-amber' : 'border-fg bg-fg') : accent ? 'border-amber/50' : group ? 'border-line-strong bg-elevated-2' : 'border-line-strong')} />
                {on && <span className={cn('animate-beat absolute inset-0 rounded-full', beat?.countIn ? 'bg-blue/40' : 'bg-amber/40')} />}
              </span>
            );
          })}
        </div>
        <div className="flex items-center gap-3 sm:gap-6">
          <button type="button" aria-label={tr('Decrease tempo')} onClick={() => setBpm(s.bpm - 1)} className="grid h-12 w-12 place-items-center rounded-full border border-line bg-elevated hover:bg-elevated-2">
            <Minus className="h-5 w-5" />
          </button>
          <div className="text-center">
            <div className="font-mono text-6xl font-bold tabular sm:text-7xl" aria-live="polite">
              {shownBpm}
            </div>
            <div className="text-xs font-bold uppercase tracking-widest text-subtle">
              {ts.unit === 8 ? '♪' : '♩'} = BPM · {tempoName(shownBpm)}
            </div>
          </div>
          <button type="button" aria-label={tr('Increase tempo')} onClick={() => setBpm(s.bpm + 1)} className="grid h-12 w-12 place-items-center rounded-full border border-line bg-elevated hover:bg-elevated-2">
            <Plus className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 w-full max-w-md">
          <Slider label={tr('Tempo')} hideLabel value={s.bpm} min={30} max={300} onChange={setBpm} format={(v) => `${v} BPM`} />
        </div>
        <div className="mt-4 flex w-full max-w-md gap-2">
          <Button size="lg" variant={running ? 'danger' : 'primary'} className="flex-1" icon={running ? <Square className="h-5 w-5" /> : <Play className="h-5 w-5" />} onClick={toggle}>
            {running ? tr('Stop') : tr('Start')}
          </Button>
          <Button size="lg" icon={<Hand className="h-5 w-5" />} onClick={tap} aria-label={tr('Tap tempo')}>
            {tr('Tap')}
          </Button>
        </div>
        <p className="mt-3 h-5 text-sm text-muted" aria-live="polite">
          {beat?.countIn ? tr('Count-in… {beat}', { beat: beat.beat + 1 }) : running ? tr('Bar {bar}', { bar: (beat?.bar ?? 0) + 1 }) : ''}
        </p>
        <p className="mt-1 hidden text-xs text-subtle desk:block">
          {trx('{space} start/stop · {T} tap tempo · {up}/{down} ±1 BPM', { space: <Kbd>Space</Kbd>, T: <Kbd>T</Kbd>, up: <Kbd>↑</Kbd>, down: <Kbd>↓</Kbd> })}
        </p>
      </div>

      <div className="space-y-4">
        <Panel title={tr('Rhythm')}>
          <div className="space-y-3">
            <div>
              <span className="mb-1 block text-xs font-semibold text-muted">{tr('Time signature')}</span>
              <Segmented label={tr('Time signature')} value={s.ts} onChange={(v) => setS((p) => ({ ...p, ts: v }))} options={TIME_SIGNATURES.map((t) => ({ value: t.id, label: t.id }))} size="sm" fullWidth />
            </div>
            <div>
              <span className="mb-1 block text-xs font-semibold text-muted">{tr('Subdivision')}</span>
              <Segmented
                label={tr('Subdivision')}
                value={s.sub}
                onChange={(v) => setS((p) => ({ ...p, sub: v }))}
                options={SUBDIVISIONS.map((d) => ({ value: d.value, label: d.label, title: d.value === 1 ? tr('Beats only') : d.value === 2 ? tr('Eighths') : d.value === 3 ? tr('Triplets') : tr('Sixteenths') }))}
                size="sm"
                fullWidth
              />
            </div>
            <Toggle label={tr('Accent first beat')} checked={s.accent} onChange={(v) => setS((p) => ({ ...p, accent: v }))} />
            <Select label={tr('Count-in')} value={String(s.countIn)} onChange={(v) => setS((p) => ({ ...p, countIn: Number(v) }))} options={[{ value: '0', label: tr('None') }, { value: '1', label: tr('1 bar') }, { value: '2', label: tr('2 bars') }]} />
          </div>
        </Panel>
        <Panel title={tr('Sound')}>
          <div className="space-y-3">
            <Select label={tr('Click sound')} value={s.sound} onChange={(v) => setS((p) => ({ ...p, sound: v as ClickSound }))} options={CLICK_SOUNDS.map((c) => ({ value: c.id, label: c.name }))} />
            <Slider label={tr('Volume')} value={s.vol} min={0} max={1} step={0.01} onChange={(v) => setS((p) => ({ ...p, vol: v }))} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </Panel>
        <Panel title={tr('Speed trainer')} action={<TrendingUp className="h-4 w-4 text-subtle" />}>
          <Toggle label={tr('Gradually increase tempo')} checked={rampOn} onChange={setRampOn} description={tr('+{step} BPM every {everyBars} bars up to {target}', { step: ramp.step, everyBars: ramp.everyBars, target: ramp.target })} />
          {rampOn && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Slider label={tr('Step')} value={ramp.step} min={1} max={10} onChange={(v) => setRamp((r) => ({ ...r, step: v }))} />
              <Slider label={tr('Bars')} value={ramp.everyBars} min={1} max={16} onChange={(v) => setRamp((r) => ({ ...r, everyBars: v }))} />
              <Slider label={tr('Target')} value={ramp.target} min={s.bpm} max={300} onChange={(v) => setRamp((r) => ({ ...r, target: v }))} />
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
