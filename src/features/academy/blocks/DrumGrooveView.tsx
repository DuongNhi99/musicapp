import { useEffect, useMemo, useRef, useState } from 'react';
import { Drum, Play, Square } from 'lucide-react';
import type { DrumGrooveBlock } from '@/data/courses';
import { DrumKit, DRUM_VOICES, type DrumVoiceId } from '@/services/audio/instruments/DrumKit';
import { DrumSequencer, type SeqPattern } from '@/features/instruments/drums/DrumSequencer';
import { useAudio } from '@/stores/audioStore';
import { Button } from '@/components/ui/Button';
import { Slider } from '@/components/ui/controls';
import { cn } from '@/utils/cn';
import { BlockShell } from './BlockShell';
import { tr } from '@/i18n';

const ORDER: DrumVoiceId[] = ['crash', 'ride', 'openhat', 'hihat', 'clap', 'snare', 'rim', 'tom-high', 'tom-mid', 'tom-low', 'kick'];

/** Looping groove on the synthesized drum kit with a step display synced to the audio clock. */
export function DrumGrooveView({ block }: { block: DrumGrooveBlock }) {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [bpm, setBpm] = useState(block.bpm);
  const seqRef = useRef<DrumSequencer | null>(null);

  const voices = useMemo(() => ORDER.filter((v) => block.rows[v]), [block.rows]);
  const pattern: SeqPattern = useMemo(() => {
    const grid: SeqPattern['grid'] = {};
    for (const v of voices) grid[v] = [...block.rows[v]!].map((c) => (c === 'X' ? 0.95 : c === 'x' ? 0.6 : 0));
    return { steps: block.steps, grid, offsets: {} };
  }, [block.rows, block.steps, voices]);

  useEffect(() => {
    const kit = new DrumKit();
    const seq = new DrumSequencer(kit, pattern, { bpm: block.bpm, swing: block.swing ?? 0 }, (s) => setStep(s));
    seqRef.current = seq;
    return () => {
      seq.stop();
      kit.dispose();
      seqRef.current = null;
    };
  }, [pattern, block.bpm, block.swing]);

  useEffect(() => {
    if (seqRef.current) seqRef.current.state = { bpm, swing: block.swing ?? 0 };
  }, [bpm, block.swing]);

  const toggle = async () => {
    const seq = seqRef.current;
    if (!seq) return;
    if (seq.isRunning) {
      seq.stop();
      setPlaying(false);
      setStep(-1);
      return;
    }
    await ensureStarted();
    seq.start();
    setPlaying(true);
  };

  const perBeat = block.steps / 4;

  return (
    <BlockShell
      title={block.title}
      kicker={tr('Drum groove')}
      icon={<Drum className="h-4 w-4" />}
      actions={
        <Button size="sm" variant={playing ? 'danger' : 'primary'} icon={playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} onClick={toggle}>
          {playing ? tr('Stop') : tr('Play loop')}
        </Button>
      }
    >
      {block.description && <p className="mb-3 text-sm text-muted">{block.description}</p>}
      <div className="scroll-x">
        <div className="min-w-[420px] space-y-1">
          <div className="flex gap-1 pl-[88px] font-mono text-[10px] text-subtle" aria-hidden>
            {Array.from({ length: block.steps }, (_, i) => (
              <span key={i} className="flex-1 text-center">
                {i % perBeat === 0 ? i / perBeat + 1 : perBeat === 2 ? '&' : ['', 'e', '&', 'a'][i % perBeat]}
              </span>
            ))}
          </div>
          {voices.map((v) => (
            <div key={v} className="flex items-center gap-1">
              <span className="w-[84px] shrink-0 truncate text-xs font-semibold text-muted">{DRUM_VOICES.find((d) => d.id === v)?.name}</span>
              {[...block.rows[v]!].map((c, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-6 flex-1 rounded border',
                    c === 'X' ? 'border-amber bg-amber' : c === 'x' ? 'border-amber/60 bg-amber/55' : i % perBeat === 0 ? 'border-line-strong bg-elevated-2' : 'border-line bg-elevated',
                    step === i && 'ring-2 ring-blue',
                  )}
                  aria-label={tr('{voice}, step {i}: {value}', { voice: DRUM_VOICES.find((d) => d.id === v)?.name ?? v, i: i + 1, value: c === '.' ? tr('rest') : tr('hit') })}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <Slider className="mt-3 max-w-xs" label={tr('Tempo')} value={bpm} min={40} max={Math.max(160, block.bpm)} onChange={setBpm} format={(v) => `${v} BPM`} />
    </BlockShell>
  );
}
