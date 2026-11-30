import { useEffect, useMemo, useRef } from 'react';
import { keyGeometry } from '@/components/music/PianoKeyboard';
import { trackKey } from '@/services/notation/types';
import type { SheetPlaybackEngine } from '../engine/SheetPlaybackEngine';

interface FallingNotesProps {
  engine: SheetPlaybackEngine;
  startMidi: number;
  endMidi: number;
  /** semitones applied to the audio (falling notes show what sounds / what to play) */
  transpose: number;
  userTracks: ReadonlySet<string>;
  /** how many quarter beats are visible above the keys */
  lookaheadBeats?: number;
  height?: number;
}

/**
 * Falling-note view ("piano roll from above"). Notes fall towards the keyboard
 * and touch it exactly when they sound. The animation reads the engine's
 * audio-clock position every frame — it never drives timing.
 */
export function FallingNotes({ engine, startMidi, endMidi, transpose, userTracks, lookaheadBeats = 8, height = 200 }: FallingNotesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const geo = useMemo(() => keyGeometry(startMidi, endMidi), [startMidi, endMidi]);
  const live = useRef({ transpose, userTracks, lookaheadBeats });
  live.current = { transpose, userTracks, lookaheadBeats };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const col = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const colors = {
      line: col('--c-border', '#2a3341'),
      bar: col('--c-border-strong', '#3a4556'),
      user: col('--c-green', '#22c55e'),
      other: col('--c-blue', '#38bdf8'),
      text: col('--c-text', '#f3f5f8'),
    };
    let raf = 0;
    let w = 0;
    let h = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const score = engine.score;

    const frame = () => {
      const { transpose: tr, userTracks: user, lookaheadBeats: look } = live.current;
      const beat = engine.position().beat;
      ctx.clearRect(0, 0, w, h);
      const yOf = (b: number) => h - ((b - beat) / look) * h;
      // bar lines
      for (const m of score.measures) {
        if (m.startBeat < beat - 0.01 || m.startBeat > beat + look) continue;
        const y = Math.round(yOf(m.startBeat)) + 0.5;
        ctx.strokeStyle = colors.bar;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // notes (sorted by start; stop once past the window)
      for (const n of score.notes) {
        if (n.startBeat > beat + look) break;
        const end = n.startBeat + n.durationBeats;
        if (end < beat) continue;
        const midi = n.midi + tr;
        const k = geo.get(midi);
        if (!k) continue;
        const isUser = user.has(trackKey(n));
        const x = k.left * w + 1;
        const kw = Math.max(3, k.width * w - 2);
        const yBottom = Math.min(h, yOf(n.startBeat));
        const yTop = yOf(end);
        const sounding = n.startBeat <= beat && end > beat;
        ctx.globalAlpha = sounding ? 1 : 0.85;
        ctx.fillStyle = isUser ? colors.user : colors.other;
        const r = Math.min(4, kw / 2);
        roundRect(ctx, x, yTop + 1, kw, Math.max(4, yBottom - yTop - 2), r);
        ctx.fill();
        if (k.black) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#000';
          roundRect(ctx, x, yTop + 1, kw, Math.max(4, yBottom - yTop - 2), r);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // hit line
      ctx.fillStyle = colors.line;
      ctx.fillRect(0, h - 2, w, 2);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [engine, geo]);

  return <canvas ref={canvasRef} className="block w-full rounded-t-lg bg-surface" style={{ height }} aria-hidden />;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
