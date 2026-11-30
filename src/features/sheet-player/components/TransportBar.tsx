import { ChevronLeft, ChevronRight, Pause, Play, Repeat, SkipBack, Square, Timer } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import type { PlayheadView } from '../hooks';

interface TransportBarProps {
  view: PlayheadView;
  measureCount: number;
  bpm: number;
  loopOn: boolean;
  metronome: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onStop: () => void;
  onRestart: () => void;
  onStep: (delta: number) => void;
  onSeekMeasure: (index: number) => void;
  onToggleLoop: () => void;
  onToggleMetronome: () => void;
}

/**
 * Sticky transport. On phones it sits just above the app's bottom nav
 * (4rem + safe area); from md up it sticks near the viewport bottom.
 */
export function TransportBar({ view, measureCount, bpm, loopOn, metronome, disabled, onToggle, onStop, onRestart, onStep, onSeekMeasure, onToggleLoop, onToggleMetronome }: TransportBarProps) {
  const playing = view.state === 'playing' || view.state === 'countin' || view.state === 'waiting';
  const stateLabel =
    view.state === 'countin' ? `Count-in ${view.countInLeft}` : view.state === 'waiting' ? 'Waiting for you' : view.state === 'playing' ? 'Playing' : view.state === 'paused' ? 'Paused' : 'Stopped';
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.5rem)] z-20 mt-4 md:bottom-3">
      <div className="card flex flex-col gap-1.5 p-2 shadow-2xl sm:p-3">
        <input
          type="range"
          className="range min-w-0"
          min={0}
          max={Math.max(0, measureCount - 1)}
          step={1}
          value={view.measureIndex}
          disabled={disabled}
          aria-label="Position (measure)"
          aria-valuetext={`Measure ${view.measureNumber}${view.pass > 1 ? ` (repeat, pass ${view.pass})` : ''} of ${view.writtenCount || measureCount}`}
          style={{ ['--fill' as string]: `${Math.min(100, view.progress * 100)}%` }}
          onChange={(e) => onSeekMeasure(Number(e.target.value))}
        />
        <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 sm:flex-nowrap sm:justify-between sm:gap-x-2">
          <div className="order-1 flex w-full min-w-0 items-baseline justify-center gap-2 text-center sm:order-2 sm:block sm:w-auto">
            <div className="shrink-0 font-mono text-sm font-bold tabular text-fg sm:text-base">
              <span className="text-subtle">M</span>
              {view.measureNumber}
              <span className="text-subtle">/{view.writtenCount || measureCount}</span>
              {view.pass > 1 && (
                <span className="ml-1 rounded bg-blue-soft px-1 text-[11px] text-blue" title={`Repeat — pass ${view.pass}`}>
                  ×{view.pass}
                </span>
              )}
              <span className="mx-1.5 text-subtle">·</span>
              <span className="text-subtle">B</span>
              {view.beat}
              <span className="text-subtle">/{view.beatsInMeasure}</span>
            </div>
            <div className={cn('truncate text-[11px] font-semibold', view.state === 'waiting' ? 'text-green' : view.state === 'countin' ? 'text-amber' : 'text-muted')}>
              {stateLabel} · <span className="font-mono tabular">{Math.round(bpm)}</span> bpm
            </div>
          </div>

          <div className="order-2 flex items-center gap-0.5 sm:order-1 sm:gap-1">
            {/* wrapper: IconButton's own inline-flex would override a `hidden` class */}
            <span className="hidden sm:contents">
              <IconButton label="Back to start" onClick={onRestart} disabled={disabled}>
                <SkipBack className="h-5 w-5" />
              </IconButton>
            </span>
            <IconButton label="Previous measure (←)" onClick={() => onStep(-1)} disabled={disabled}>
              <ChevronLeft className="h-5 w-5" />
            </IconButton>
            <IconButton label={playing ? 'Pause (Space)' : 'Play (Space)'} variant="primary" size="lg" onClick={onToggle} disabled={disabled} className="rounded-full">
              {playing ? <Pause className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6" />}
            </IconButton>
            <IconButton label="Next measure (→)" onClick={() => onStep(1)} disabled={disabled}>
              <ChevronRight className="h-5 w-5" />
            </IconButton>
            <IconButton label="Stop (back to start)" onClick={onStop} disabled={disabled}>
              <Square className="h-4 w-4" />
            </IconButton>
          </div>

          <div className="order-3 flex items-center gap-0.5 sm:gap-1">
            <IconButton label="Loop A–B (L)" active={loopOn} onClick={onToggleLoop} disabled={disabled}>
              <Repeat className="h-5 w-5" />
            </IconButton>
            {/* on phones the metronome toggle lives in the practice panel */}
            <span className="hidden sm:contents">
              <IconButton label="Metronome click" active={metronome} onClick={onToggleMetronome} disabled={disabled}>
                <Timer className="h-5 w-5" />
              </IconButton>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
