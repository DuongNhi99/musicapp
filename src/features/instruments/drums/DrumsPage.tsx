import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Play, Square, Circle, Eraser, Magnet, Save, Trash2, FolderOpen, Volume2 } from 'lucide-react';
import { DrumKit, DRUM_VOICES, type DrumVoiceId } from '@/services/audio/instruments/DrumKit';
import { audioEngine, gainToDb } from '@/services/audio/AudioEngine';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import { Button, IconButton } from '@/components/ui/Button';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { Badge, Kbd } from '@/components/ui/display';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { db } from '@/services/storage/db';
import { cn } from '@/utils/cn';
import { formatRelative } from '@/utils/format';
import { StudioHeader } from '../shared/StudioHeader';
import { DrumSequencer, type SeqPattern } from './DrumSequencer';
import { PRESET_PATTERNS, SEQ_VOICES, emptyPattern, resizePattern } from './patterns';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

const PAD_COLORS: Record<string, string> = {
  amber: 'border-amber/40 data-[hit=true]:bg-amber data-[hit=true]:text-on-amber',
  blue: 'border-blue/40 data-[hit=true]:bg-blue data-[hit=true]:text-on-blue',
  green: 'border-green/40 data-[hit=true]:bg-green data-[hit=true]:text-on-green',
  slate: 'border-line-strong data-[hit=true]:bg-fg data-[hit=true]:text-bg',
};

export default function DrumsPage() {
  usePracticeActivity('drums');
  const setSetting = useSettings((s) => s.set);
  const ensureStarted = useAudio((s) => s.ensureStarted);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/drums'), [setSetting]);

  const [kit, setKit] = useState<DrumKit | null>(null);
  const [pattern, setPattern] = useState<SeqPattern>(() => structuredClone(PRESET_PATTERNS[0].pattern));
  const [bpm, setBpm] = useState(96);
  const [swing, setSwing] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [libraryOpen, setLibraryOpen] = useState(false);
  const seqRef = useRef<DrumSequencer | null>(null);
  const saved = useLiveQuery(() => db.drumPatterns.orderBy('createdAt').reverse().toArray(), []);

  useEffect(() => {
    const k = new DrumKit();
    setKit(k);
    const seq = new DrumSequencer(k, pattern, { bpm, swing }, (s) => setCurrentStep(s));
    seqRef.current = seq;
    return () => {
      seq.stop();
      k.dispose();
      seqRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (seqRef.current) seqRef.current.pattern = pattern;
  }, [pattern]);
  useEffect(() => {
    if (seqRef.current) seqRef.current.state = { bpm, swing };
  }, [bpm, swing]);
  useEffect(() => kit?.setVolume(gainToDb(volume)), [kit, volume]);

  const flashPad = useCallback((v: DrumVoiceId) => {
    setHits((h) => ({ ...h, [v]: (h[v] ?? 0) + 1 }));
  }, []);

  const hitPad = useCallback(
    (voice: DrumVoiceId, velocity = 0.9) => {
      void ensureStarted();
      kit?.trigger(voice, velocity);
      flashPad(voice);
      const seq = seqRef.current;
      if (recording && seq?.isRunning && SEQ_VOICES.includes(voice)) {
        // compensate output latency: the player hears audio late and hits in time with what they hear
        const loc = seq.locate(audioEngine.now() - audioEngine.outputLatency);
        if (loc) {
          setPattern((p) => {
            const grid = { ...p.grid, [voice]: [...(p.grid[voice] ?? new Array(p.steps).fill(0))] };
            const offsets = { ...p.offsets, [voice]: [...(p.offsets[voice] ?? new Array(p.steps).fill(0))] };
            grid[voice]![loc.step] = Math.max(0.5, velocity);
            offsets[voice]![loc.step] = loc.offset;
            return { ...p, grid, offsets };
          });
        }
      }
    },
    [kit, ensureStarted, flashPad, recording],
  );

  const keyMap = useMemo(() => new Map(DRUM_VOICES.map((v) => [v.key.toLowerCase(), v.id])), []);
  useGlobalKeys({
    onDown: (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
        return;
      }
      const v = keyMap.get(e.key.toLowerCase());
      if (v) hitPad(v);
    },
  });

  const togglePlay = async () => {
    const seq = seqRef.current;
    if (!seq) return;
    if (seq.isRunning) {
      seq.stop();
      setPlaying(false);
      setRecording(false);
      setCurrentStep(-1);
      return;
    }
    await ensureStarted();
    seq.start();
    setPlaying(true);
  };

  const toggleCell = (voice: DrumVoiceId, step: number) => {
    setPattern((p) => {
      const row = [...(p.grid[voice] ?? new Array(p.steps).fill(0))];
      row[step] = row[step] ? 0 : step % (p.steps / 4) === 0 ? 0.95 : 0.75;
      const off = [...(p.offsets[voice] ?? new Array(p.steps).fill(0))];
      off[step] = 0;
      if (row[step] && !playing) {
        void ensureStarted();
        kit?.trigger(voice, row[step]);
      }
      return { ...p, grid: { ...p.grid, [voice]: row }, offsets: { ...p.offsets, [voice]: off } };
    });
  };

  const quantize = () => {
    setPattern((p) => ({ ...p, offsets: {} }));
    toast.success(tr('Pattern quantized'), tr('All hits snapped to the grid.'));
  };

  const hasOffsets = Object.values(pattern.offsets).some((row) => row?.some((o) => Math.abs(o) > 0.02));

  const savePattern = async () => {
    const name = tr('Pattern {count}', { count: (saved?.length ?? 0) + 1 });
    await db.drumPatterns.add({ name, bpm, steps: pattern.steps, swing, grid: pattern.grid as Record<string, number[]>, offsets: pattern.offsets as Record<string, number[]>, createdAt: Date.now() });
    toast.success(tr('Pattern saved'), name);
  };

  return (
    <div>
      <StudioHeader title={tr('Drum Pads & Sequencer')} subtitle={tr('Synthesized kit · tap pads or use your keyboard · build loops on the step grid')} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Pads */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {DRUM_VOICES.map((v) => (
              <Pad key={v.id} voice={v.id} label={v.name} short={v.short} hint={v.key} color={v.color} hitCount={hits[v.id] ?? 0} onHit={hitPad} />
            ))}
          </div>
          <p className="mt-3 hidden text-xs text-subtle desk:block">
            {trx('Keys: {Q}{W}{E}{R} / {A}{S}{D}{F} / {Z}{X}{C}{V} · {space} play/stop. Tap near the pad centre for a louder hit.', { Q: <Kbd>Q</Kbd>, W: <Kbd>W</Kbd>, E: <Kbd>E</Kbd>, R: <Kbd>R</Kbd>, A: <Kbd>A</Kbd>, S: <Kbd>S</Kbd>, D: <Kbd>D</Kbd>, F: <Kbd>F</Kbd>, Z: <Kbd>Z</Kbd>, X: <Kbd>X</Kbd>, C: <Kbd>C</Kbd>, V: <Kbd>V</Kbd>, space: <Kbd>Space</Kbd> })}
          </p>
        </div>

        {/* Sequencer */}
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button variant={playing ? 'danger' : 'primary'} icon={playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={togglePlay}>
              {playing ? tr('Stop') : tr('Play')}
            </Button>
            <Button
              variant={recording ? 'danger' : 'secondary'}
              icon={<Circle className={cn('h-4 w-4', recording ? 'fill-current' : 'fill-red text-red')} />}
              onClick={async () => {
                if (!recording && !playing) await togglePlay();
                setRecording((r) => !r);
              }}
              aria-pressed={recording}
              title={tr('Record pad hits into the loop while it plays')}
            >
              {recording ? tr('Recording') : tr('Record')}
            </Button>
            <Button className="max-sm:px-2.5" icon={<Magnet className="h-4 w-4" />} onClick={quantize} disabled={!hasOffsets} title={tr('Snap recorded hits to the grid')}>
              {tr('Quantize')}
            </Button>
            <Button variant="ghost" className="max-sm:px-2.5" icon={<Eraser className="h-4 w-4" />} onClick={() => setPattern(emptyPattern(pattern.steps))}>
              {tr('Clear')}
            </Button>
            <div className="ml-auto flex gap-1">
              <IconButton label={tr('Save pattern')} variant="secondary" onClick={savePattern}>
                <Save className="h-4 w-4" />
              </IconButton>
              <IconButton label={tr('Open saved patterns')} variant="secondary" onClick={() => setLibraryOpen(true)}>
                <FolderOpen className="h-4 w-4" />
              </IconButton>
            </div>
          </div>

          <div className="scroll-x">
            {/* wide enough for finger-sized steps on touch; voice names stay in view while scrolling */}
            <div className="min-w-[calc(var(--steps)*1.6rem+6.5rem)] pointer-coarse:min-w-[calc(var(--steps)*2.75rem+6.75rem)]" style={{ ['--steps' as string]: pattern.steps }}>
              {SEQ_VOICES.map((voice) => {
                const meta = DRUM_VOICES.find((d) => d.id === voice)!;
                const row = pattern.grid[voice] ?? [];
                return (
                  <div key={voice} className="mb-1 flex items-center gap-1">
                    <button type="button" onClick={() => hitPad(voice)} className="sticky left-0 z-10 h-tap-sm w-20 shrink-0 bg-surface pr-1 text-left text-xs font-semibold leading-tight text-muted hover:text-fg sm:w-24">
                      {meta.name}
                    </button>
                    <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${pattern.steps}, minmax(0, 1fr))` }}>
                      {Array.from({ length: pattern.steps }, (_, s) => {
                        const vel = row[s] ?? 0;
                        const off = pattern.offsets[voice]?.[s] ?? 0;
                        const beat = s % (pattern.steps / 4) === 0;
                        return (
                          <button
                            key={s}
                            type="button"
                            aria-label={tr('{name}, step {s}: {value}', { name: meta.name, s: s + 1, value: vel ? tr('on') : tr('off') })}
                            aria-pressed={!!vel}
                            onClick={() => toggleCell(voice, s)}
                            className={cn(
                              'relative h-tap-sm rounded-md border transition-colors',
                              vel ? 'border-amber bg-amber' : beat ? 'border-line-strong bg-elevated-2' : 'border-line bg-elevated',
                              currentStep === s && 'ring-2 ring-blue',
                            )}
                            style={vel ? { opacity: 0.45 + vel * 0.55 } : undefined}
                          >
                            {vel > 0 && Math.abs(off) > 0.02 && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-on-amber" style={{ left: `${50 + off * 80}%` }} aria-hidden />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div className="flex gap-1 pl-[84px] sm:pl-[100px]">
                <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${pattern.steps}, minmax(0, 1fr))` }}>
                  {Array.from({ length: pattern.steps }, (_, s) => (
                    <div key={s} className={cn('h-1.5 rounded-full', currentStep === s ? 'bg-blue' : 'bg-transparent')} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          {hasOffsets && <p className="mt-2 text-xs text-muted">{tr('Dots show recorded timing (left = early, right = late). Quantize snaps them to the grid.')}</p>}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Slider label={tr('Tempo')} value={bpm} min={40} max={220} onChange={setBpm} format={(v) => `${v} BPM`} />
            <Slider label={tr('Swing')} value={swing} min={0} max={0.6} step={0.05} onChange={setSwing} format={(v) => `${Math.round(v * 100)}%`} disabled={pattern.steps === 4} />
            <Slider label={tr('Kit volume')} icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
            <div>
              <span className="mb-1 block text-xs font-semibold text-muted">{tr('Steps')}</span>
              <Segmented label={tr('Steps')} value={pattern.steps} onChange={(n) => setPattern((p) => resizePattern(p, n))} options={[4, 8, 16].map((n) => ({ value: n as 4 | 8 | 16, label: String(n) }))} size="sm" />
            </div>
          </div>
          <div className="mt-3">
            <Select
              label={tr('Load a preset groove')}
              value=""
              onChange={(id) => {
                const p = PRESET_PATTERNS.find((x) => x.id === id);
                if (p) {
                  setPattern(structuredClone(p.pattern));
                  setBpm(p.bpm);
                  setSwing(p.swing);
                }
              }}
              options={[{ value: '', label: tr('Choose a preset…'), disabled: true }, ...PRESET_PATTERNS.map((p) => ({ value: p.id, label: `${p.name} · ${p.bpm} BPM` }))]}
            />
          </div>
        </div>
      </div>

      <Modal open={libraryOpen} onClose={() => setLibraryOpen(false)} title={tr('Saved patterns')} variant="drawer">
        {!saved?.length ? (
          <EmptyState title={tr('No saved patterns')} description={tr('Build or record a groove and press save.')} />
        ) : (
          <ul className="space-y-2">
            {saved.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-xl border border-line bg-elevated p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">
                    {tr('{steps} steps · {bpm} BPM · {time}', { steps: p.steps, bpm: p.bpm, time: formatRelative(p.createdAt) })} {p.offsets && <Badge>{tr('live timing')}</Badge>}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setPattern({ steps: p.steps as 4 | 8 | 16, grid: p.grid, offsets: p.offsets ?? {} });
                    setBpm(p.bpm);
                    setSwing(p.swing);
                    setLibraryOpen(false);
                  }}
                >
                  {tr('Load')}
                </Button>
                <IconButton label={tr('Delete {name}', { name: p.name })} onClick={() => p.id && db.drumPatterns.delete(p.id)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

function Pad({ voice, label, short, hint, color, hitCount, onHit }: { voice: DrumVoiceId; label: string; short: string; hint: string; color: string; hitCount: number; onHit: (v: DrumVoiceId, vel: number) => void }) {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!hitCount) return;
    setLit(true);
    const t = window.setTimeout(() => setLit(false), 110);
    return () => window.clearTimeout(t);
  }, [hitCount]);
  return (
    <button
      type="button"
      data-hit={lit}
      onPointerDown={(e) => {
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        const dist = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
        onHit(voice, 1 - dist * 0.45);
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          onHit(voice, 0.9);
        }
      }}
      className={cn('touch-none-select flex aspect-square flex-col items-center justify-center rounded-2xl border-2 bg-elevated text-fg transition-[background-color,transform] duration-75 active:scale-[0.96]', PAD_COLORS[color])}
    >
      <span aria-hidden className="text-xl font-extrabold">{short}</span>
      <span className="mt-0.5 max-w-full px-0.5 text-center text-3xs font-semibold leading-tight opacity-80">{label}</span>
      <span aria-hidden className="mt-1 hidden rounded border border-current/30 px-1 font-mono text-3xs opacity-60 desk:block">{hint}</span>
      <span className="sr-only">{tr('(key {hint})', { hint })}</span>
    </button>
  );
}
