import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useSettings } from '@/stores/settingsStore';
import { barStartSec, chordEndSec, chordStartSec, formatTime, prettyChord, transposeChord } from '@/services/backing-tracks/timing';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from '../useBackingTrackPlayer';
import { usePlayheadFrame, type BeatClock } from '../usePlayhead';
import { tr } from '@/i18n';

function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * Real waveform: min/max peaks computed from the decoded audio (summed stems
 * or the mix). Click or drag to seek. Shows the chord timeline (from the
 * track's metadata), bar lines and A/B loop markers.
 */
export function Waveform({ track, peaks, clock, height = 96, compact = false }: { track: BackingTrack; peaks: Float32Array | null; clock: BeatClock; height?: number; compact?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const playedRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const theme = useSettings((s) => s.theme);
  const abA = useBackingTrackPlayer((s) => s.abA);
  const playerStatus = useBackingTrackPlayer((s) => s.status);
  const abB = useBackingTrackPlayer((s) => s.abB);
  const loopMode = useBackingTrackPlayer((s) => s.loopMode);
  const transpose = useBackingTrackPlayer((s) => s.transpose);
  const seek = useBackingTrackPlayer((s) => s.seek);
  const position = useBackingTrackPlayer((s) => s.position);
  const dur = track.durationSec;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // draw both layers (unplayed + played colour) whenever data/size/theme change
  useEffect(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const muted = cssVar('--c-border-strong', '#3a4556');
    const played = cssVar('--c-amber', '#f59e0b');
    const grid = cssVar('--c-border', '#2a3341');
    for (const [canvas, color, withGrid] of [
      [baseRef.current, muted, true],
      [playedRef.current, played, false],
    ] as const) {
      if (!canvas || !width) continue;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const g = canvas.getContext('2d');
      if (!g) continue;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, width, height);
      if (withGrid) {
        g.fillStyle = grid;
        for (let b = 0; b <= track.bars; b++) {
          const x = Math.round((barStartSec(track, b) / dur) * width);
          g.fillRect(Math.min(width - 1, x), 0, 1, height);
        }
      }
      if (!peaks) continue;
      g.fillStyle = color;
      const buckets = peaks.length / 2;
      const mid = height / 2;
      const barW = 2;
      const gap = 1;
      for (let x = 0; x < width; x += barW + gap) {
        const k0 = Math.floor((x / width) * buckets);
        const k1 = Math.max(k0 + 1, Math.floor(((x + barW) / width) * buckets));
        let mn = 0;
        let mx = 0;
        for (let k = k0; k < k1 && k < buckets; k++) {
          mn = Math.min(mn, peaks[k * 2]);
          mx = Math.max(mx, peaks[k * 2 + 1]);
        }
        const top = mid - mx * (mid - 2);
        const bot = mid - mn * (mid - 2);
        g.fillRect(x, top, barW, Math.max(1, bot - top));
      }
    }
  }, [peaks, width, height, theme, track, dur]);

  usePlayheadFrame((pos) => {
    const f = Math.max(0, Math.min(1, pos / dur));
    if (progressRef.current) progressRef.current.style.width = `${f * 100}%`;
    if (headRef.current) headRef.current.style.left = `${f * 100}%`;
  });

  const fracFromEvent = (e: ReactPointerEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(fracFromEvent(e));
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag !== null) setDrag(fracFromEvent(e));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag === null) return;
    const f = fracFromEvent(e);
    setDrag(null);
    seek(f * dur);
  };

  const abVisible = abA !== null || abB !== null;
  const a = abA ?? 0;
  const b = abB ?? dur;
  const pct = (t: number) => `${(t / dur) * 100}%`;
  const display = (s: string) => prettyChord(transposeChord(s, transpose, track.key, track.mode));

  return (
    <div className="select-none">
      {/* chord timeline from metadata */}
      <div className={cn('relative mb-1', compact ? 'h-6' : 'h-8')} aria-label={tr('Chord timeline')}>
        {track.chords.map((c, i) => {
          const s = chordStartSec(track, c);
          const e = chordEndSec(track, c);
          const active = i === clock.chordIdx;
          return (
            <div
              key={i}
              className={cn(
                'absolute top-0 flex h-full items-center overflow-hidden rounded-md border font-bold transition-colors',
                compact ? 'justify-center px-0.5 text-[10px]' : 'px-1.5 text-xs',
                active ? 'border-amber bg-amber text-on-amber' : 'border-line bg-elevated text-muted',
              )}
              style={{ left: `calc(${pct(s)} + 1px)`, width: `calc(${pct(e - s)} - 2px)` }}
              title={tr('{chord} · bar {bar}', { chord: display(c.symbol), bar: c.startBar + 1 })}
            >
              <span className={compact ? "overflow-hidden whitespace-nowrap" : "truncate"}>{display(c.symbol)}</span>
            </div>
          );
        })}
      </div>

      <div
        ref={wrapRef}
        role="slider"
        tabIndex={0}
        aria-label={tr('Seek (waveform)')}
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(position)}
        aria-valuetext={tr('{time} of {time2}', { time: formatTime(position), time2: formatTime(dur) })}
        className="touch-none-select relative cursor-pointer overflow-hidden rounded-lg bg-elevated/40"
        style={{ height }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => setDrag(null)}
      >
        {abVisible && loopMode === 'ab' && <div className="pointer-events-none absolute inset-y-0 bg-amber-soft" style={{ left: pct(a), width: pct(Math.max(0, b - a)) }} />}
        <canvas ref={baseRef} className="pointer-events-none absolute inset-0" />
        <div ref={progressRef} className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden" style={{ width: '0%' }}>
          <canvas ref={playedRef} className="absolute inset-y-0 left-0" />
        </div>
        {!peaks && <div className="absolute inset-0 grid place-items-center text-xs text-subtle">{playerStatus === 'error' ? tr('Waveform unavailable') : tr('Analysing audio…')}</div>}
        {abA !== null && <Marker at={pct(abA)} label="A" />}
        {abB !== null && <Marker at={pct(abB)} label="B" />}
        <div ref={headRef} className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-fg shadow-[0_0_6px_rgba(0,0,0,0.5)]" style={{ left: '0%' }} />
        {drag !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-blue" style={{ left: `${drag * 100}%` }}>
            <span className="absolute -top-0 left-1 rounded bg-blue px-1 font-mono text-[10px] font-bold text-white">{formatTime(drag * dur)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Marker({ at, label }: { at: string; label: string }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-amber" style={{ left: at }}>
      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t bg-amber px-1 font-mono text-[10px] font-extrabold text-on-amber">{label}</span>
    </div>
  );
}

/** Beat dots + bar counter, synced to the audio clock. */
export function BeatIndicator({ track, clock, className }: { track: BackingTrack; clock: BeatClock; className?: string }) {
  const isPlaying = useBackingTrackPlayer((s) => s.isPlaying);
  const bpb = track.timeSignature[0];
  const bar = Math.max(0, clock.bar);
  return (
    <div className={cn('flex items-center gap-2', className)} aria-label={tr('Bar {bar}, beat {beat}', { bar: bar + 1, beat: clock.beat + 1 })}>
      <div className="flex gap-1">
        {Array.from({ length: bpb }, (_, i) => (
          <span
            key={i}
            className={cn('h-2.5 w-2.5 rounded-full transition-colors duration-75', isPlaying && i === clock.beat ? (i === 0 ? 'bg-amber' : 'bg-fg') : 'bg-elevated-2')}
          />
        ))}
      </div>
      <span className="font-mono text-xs text-muted tabular">
        {tr('Bar {bar}/{bars} · {beat}', { bar: String(bar + 1).padStart(2, ' '), bars: track.bars, beat: clock.beat + 1 })}
      </span>
    </div>
  );
}
