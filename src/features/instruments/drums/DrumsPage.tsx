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
    toast.success('Pattern quantized', 'All hits snapped to the grid.');
  };

  const hasOffsets = Object.values(pattern.offsets).some((row) => row?.some((o) => Math.abs(o) > 0.02));

  const savePattern = async () => {
    const name = `Pattern ${(saved?.length ?? 0) + 1}`;
    await db.drumPatterns.add({ name, bpm, steps: pattern.steps, swing, grid: pattern.grid as Record<string, number[]>, offsets: pattern.offsets as Record<string, number[]>, createdAt: Date.now() });
    toast.success('Pattern saved', name);
  };

  return (
    <div>
      <StudioHeader title="Drum Pads & Sequencer" subtitle="Synthesized kit · tap pads or use your keyboard · build loops on the step grid" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Pads */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {DRUM_VOICES.map((v) => (
              <Pad key={v.id} voice={v.id} label={v.name} short={v.short} hint={v.key} color={v.color} hitCount={hits[v.id] ?? 0} onHit={hitPad} />
            ))}
          </div>
          <p className="mt-3 hidden text-xs text-subtle sm:block">
            Keys: <Kbd>Q</Kbd><Kbd>W</Kbd><Kbd>E</Kbd><Kbd>R</Kbd> / <Kbd>A</Kbd><Kbd>S</Kbd><Kbd>D</Kbd><Kbd>F</Kbd> / <Kbd>Z</Kbd><Kbd>X</Kbd><Kbd>C</Kbd><Kbd>V</Kbd> · <Kbd>Space</Kbd> play/stop. Tap near the pad centre for a louder hit.
          </p>
        </div>

        {/* Sequencer */}
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button variant={playing ? 'danger' : 'primary'} icon={playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={togglePlay}>
              {playing ? 'Stop' : 'Play'}
            </Button>
            <Button
              variant={recording ? 'danger' : 'secondary'}
              icon={<Circle className={cn('h-4 w-4', recording ? 'fill-current' : 'fill-red text-red')} />}
              onClick={async () => {
                if (!recording && !playing) await togglePlay();
                setRecording((r) => !r);
              }}
              aria-pressed={recording}
              title="Record pad hits into the loop while it plays"
            >
              {recording ? 'Recording' : 'Record'}
            </Button>
            <Button icon={<Magnet className="h-4 w-4" />} onClick={quantize} disabled={!hasOffsets} title="Snap recorded hits to the grid">
              Quantize
            </Button>
            <Button variant="ghost" icon={<Eraser className="h-4 w-4" />} onClick={() => setPattern(emptyPattern(pattern.steps))}>
              Clear
            </Button>
            <div className="ml-auto flex gap-1">
              <IconButton label="Save pattern" variant="secondary" onClick={savePattern}>
                <Save className="h-4 w-4" />
              </IconButton>
              <IconButton label="Open saved patterns" variant="secondary" onClick={() => setLibraryOpen(true)}>
                <FolderOpen className="h-4 w-4" />
              </IconButton>
            </div>
          </div>

          <div className="scroll-x">
            <div className="min-w-[520px]">
              {SEQ_VOICES.map((voice) => {
                const meta = DRUM_VOICES.find((d) => d.id === voice)!;
                const row = pattern.grid[voice] ?? [];
                return (
                  <div key={voice} className="mb-1 flex items-center gap-1">
                    <button type="button" onClick={() => hitPad(voice)} className="w-24 shrink-0 truncate rounded-md px-2 py-1 text-left text-xs font-semibold text-muted hover:bg-elevated hover:text-fg">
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
                            aria-label={`${meta.name} step ${s + 1}${vel ? ' on' : ' off'}`}
                            aria-pressed={!!vel}
                            onClick={() => toggleCell(voice, s)}
                            className={cn(
                              'relative h-8 rounded-md border transition-colors',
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
              <div className="flex gap-1 pl-[100px]">
                <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${pattern.steps}, minmax(0, 1fr))` }}>
                  {Array.from({ length: pattern.steps }, (_, s) => (
                    <div key={s} className={cn('h-1.5 rounded-full', currentStep === s ? 'bg-blue' : 'bg-transparent')} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          {hasOffsets && <p className="mt-2 text-xs text-muted">Dots show recorded timing (left = early, right = late). Quantize snaps them to the grid.</p>}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Slider label="Tempo" value={bpm} min={40} max={220} onChange={setBpm} format={(v) => `${v} BPM`} />
            <Slider label="Swing" value={swing} min={0} max={0.6} step={0.05} onChange={setSwing} format={(v) => `${Math.round(v * 100)}%`} disabled={pattern.steps === 4} />
            <Slider label="Kit volume" icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
            <div>
              <span className="mb-1 block text-xs font-semibold text-muted">Steps</span>
              <Segmented label="Steps" value={pattern.steps} onChange={(n) => setPattern((p) => resizePattern(p, n))} options={[4, 8, 16].map((n) => ({ value: n as 4 | 8 | 16, label: String(n) }))} size="sm" />
            </div>
          </div>
          <div className="mt-3">
            <Select
              label="Load a preset groove"
              value=""
              onChange={(id) => {
                const p = PRESET_PATTERNS.find((x) => x.id === id);
                if (p) {
                  setPattern(structuredClone(p.pattern));
                  setBpm(p.bpm);
                  setSwing(p.swing);
                }
              }}
              options={[{ value: '', label: 'Choose a preset…', disabled: true }, ...PRESET_PATTERNS.map((p) => ({ value: p.id, label: `${p.name} · ${p.bpm} BPM` }))]}
            />
          </div>
        </div>
      </div>

      <Modal open={libraryOpen} onClose={() => setLibraryOpen(false)} title="Saved patterns" variant="drawer">
        {!saved?.length ? (
          <EmptyState title="No saved patterns" description="Build or record a groove and press save." />
        ) : (
          <ul className="space-y-2">
            {saved.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-xl border border-line bg-elevated p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">
                    {p.steps} steps · {p.bpm} BPM · {formatRelative(p.createdAt)} {p.offsets && <Badge>live timing</Badge>}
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
                  Load
                </Button>
                <IconButton label={`Delete ${p.name}`} onClick={() => p.id && db.drumPatterns.delete(p.id)}>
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
      <span aria-hidden className="text-base font-extrabold sm:text-lg">{short}</span>
      <span className="mt-0.5 max-w-full truncate px-1 text-[10px] font-semibold opacity-70">{label}</span>
      <span aria-hidden className="mt-1 hidden rounded border border-current/30 px-1 font-mono text-[10px] opacity-60 sm:block">{hint}</span>
      <span className="sr-only">(key {hint})</span>
    </button>
  );
}
