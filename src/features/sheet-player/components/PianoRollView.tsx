import { memo, useEffect, useRef } from 'react';
import { measureIndexAt } from '@/services/notation/timeline';
import { midiToName } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import type { SheetPlaybackEngine } from '../engine/SheetPlaybackEngine';
import { tr } from '@/i18n';

interface PianoRollViewProps {
  engine: SheetPlaybackEngine;
  loop: { from: number; to: number } | null;
  onMeasureClick: (measureIndex: number) => void;
  /** horizontal zoom (1 = 56 px per beat) */
  zoom: number;
  className?: string;
}

const PART_COLORS = ['#f59e0b', '#38bdf8', '#22c55e', '#f87171', '#a78bfa', '#f472b6'];

/**
 * Honest timeline view for scores without engraving data (MIDI). Notes are
 * drawn as bars (pitch ↕, time ↔) and scroll past a fixed playhead.
 */
export const PianoRollView = memo(function PianoRollView({ engine, loop, onMeasureClick, zoom, className }: PianoRollViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const live = useRef({ loop, onMeasureClick, zoom });
  live.current = { loop, onMeasureClick, zoom };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const score = engine.score;
    const notes = score.notes;
    const lo = Math.max(0, Math.min(...notes.map((n) => n.midi)) - 2);
    const hi = Math.min(127, Math.max(...notes.map((n) => n.midi)) + 2);
    const css = getComputedStyle(document.documentElement);
    const col = (v: string, fb: string) => css.getPropertyValue(v).trim() || fb;
    const C = {
      bg: col('--c-surface', '#191f2a'),
      lane: col('--c-elevated', '#252d3a'),
      line: col('--c-border', '#2a3341'),
      strong: col('--c-border-strong', '#3a4556'),
      text: col('--c-muted', '#a3adbd'),
      amber: col('--c-amber', '#f59e0b'),
      blue: col('--c-blue', '#38bdf8'),
    };
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = wrap.clientWidth;
      h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const LABEL_W = 34;
    const TOP = 18;
    let raf = 0;
    const draw = () => {
      const pos = engine.position();
      const pxb = 56 * live.current.zoom;
      const playX = LABEL_W + (w - LABEL_W) * 0.25;
      const x0Beat = pos.beat - (playX - LABEL_W) / pxb;
      const x1Beat = x0Beat + (w - LABEL_W) / pxb;
      const rows = hi - lo + 1;
      const rowH = (h - TOP) / rows;
      const xOf = (b: number) => LABEL_W + (b - x0Beat) * pxb;
      const yOf = (m: number) => TOP + (hi - m) * rowH;

      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, w, h);
      // black-key lanes
      for (let m = lo; m <= hi; m++) {
        if ([1, 3, 6, 8, 10].includes(m % 12)) {
          ctx.fillStyle = C.lane;
          ctx.fillRect(LABEL_W, yOf(m), w - LABEL_W, rowH);
        }
      }
      // loop region
      const lp = live.current.loop;
      if (lp) {
        const a = score.measures[lp.from];
        const b = score.measures[lp.to];
        if (a && b) {
          ctx.fillStyle = 'rgba(56,189,248,0.12)';
          const xa = Math.max(LABEL_W, xOf(a.startBeat));
          const xb = xOf(b.startBeat + b.lengthBeats);
          if (xb > xa) ctx.fillRect(xa, TOP, xb - xa, h - TOP);
        }
      }
      // measures
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = 'top';
      for (const m of score.measures) {
        if (m.startBeat > x1Beat) break;
        if (m.startBeat + m.lengthBeats < x0Beat) continue;
        const x = xOf(m.startBeat);
        if (x >= LABEL_W) {
          ctx.fillStyle = C.strong;
          ctx.fillRect(x, TOP, 1, h - TOP);
          ctx.fillStyle = C.text;
          ctx.fillText(m.number, x + 3, 3);
        }
      }
      // notes
      const sounding = new Set<number>();
      for (const n of notes) {
        if (n.startBeat > x1Beat) break;
        if (n.startBeat + n.durationBeats < x0Beat) continue;
        const xa = Math.max(LABEL_W, xOf(n.startBeat));
        const xb = xOf(n.startBeat + n.durationBeats);
        if (xb <= LABEL_W) continue;
        const on = n.startBeat <= pos.beat + 1e-4 && n.startBeat + n.durationBeats > pos.beat + 1e-4;
        if (on) sounding.add(n.midi);
        ctx.globalAlpha = on ? 1 : 0.72;
        ctx.fillStyle = PART_COLORS[n.part % PART_COLORS.length];
        const y = yOf(n.midi) + 0.5;
        const hh = Math.max(2, rowH - 1);
        ctx.beginPath();
        ctx.roundRect(xa, y, Math.max(2, xb - xa - 1), hh, Math.min(3, hh / 2));
        ctx.fill();
        if (on) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      // pitch labels
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, LABEL_W, h);
      ctx.fillStyle = C.line;
      ctx.fillRect(LABEL_W - 1, 0, 1, h);
      ctx.textBaseline = 'middle';
      for (let m = lo; m <= hi; m++) {
        if (m % 12 !== 0 && !(rowH >= 11 && sounding.has(m))) continue;
        ctx.fillStyle = sounding.has(m) ? C.amber : C.text;
        ctx.fillText(midiToName(m), 2, yOf(m) + rowH / 2);
      }
      // playhead
      ctx.fillStyle = C.amber;
      ctx.fillRect(playX - 1, 0, 2, h);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < LABEL_W) return;
      const pxb = 56 * live.current.zoom;
      const playX = LABEL_W + (w - LABEL_W) * 0.25;
      const beat = engine.position().beat + (x - playX) / pxb;
      if (beat < 0 || beat > score.totalBeats) return;
      live.current.onMeasureClick(measureIndexAt(score.measures, beat));
    };
    canvas.addEventListener('click', onClick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('click', onClick);
    };
  }, [engine]);

  return (
    <div ref={wrapRef} className={cn('relative h-[260px] overflow-hidden rounded-xl border border-line sm:h-[340px]', className)}>
      <canvas ref={canvasRef} className="block cursor-pointer" aria-label={tr('Piano roll of the MIDI file. Click to jump to a measure.')} role="img" />
    </div>
  );
});
