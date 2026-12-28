import { memo, useEffect, useRef, useState } from 'react';
import { OsmdRenderer } from '@/services/notation/OsmdRenderer';
import type { SheetRenderer } from '@/services/notation/SheetRenderer';
import { measureIndexAt } from '@/services/notation/timeline';
import { writtenIndexOf, writtenStartOf } from '@/services/notation/repeats';
import { LoadingBlock } from '@/components/feedback/States';
import { cn } from '@/utils/cn';
import type { SheetPlaybackEngine } from '../engine/SheetPlaybackEngine';
import { tr } from '@/i18n';

interface NotationViewProps {
  xml: string;
  engine: SheetPlaybackEngine;
  zoom: number;
  follow: boolean;
  loop: { from: number; to: number } | null;
  onMeasureClick: (measureIndex: number) => void;
  onRenderError: (message: string) => void;
  className?: string;
}

/**
 * Engraved notation (OSMD) with a cursor and current-measure highlight that
 * follow the engine's audio-clock position, plus optional auto-scroll.
 */
export const NotationView = memo(function NotationView({ xml, engine, zoom, follow, loop, onMeasureClick, onRenderError, className }: NotationViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<SheetRenderer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const live = useRef({ follow, loop, onMeasureClick, onRenderError, zoom });
  live.current = { follow, loop, onMeasureClick, onRenderError, zoom };

  // create / load / dispose the renderer per document
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    setStatus('loading');
    const r = new OsmdRenderer(host, { zoom: live.current.zoom });
    rendererRef.current = r;
    let cancelled = false;
    // let the loading state paint before the (synchronous, heavy) layout
    const t = window.setTimeout(() => {
      r.load(xml).then(
        () => !cancelled && setStatus('ready'),
        (e: unknown) => {
          if (cancelled) return;
          setStatus('error');
          live.current.onRenderError(e instanceof Error ? e.message : tr('The notation could not be rendered.'));
        },
      );
    }, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
      r.dispose();
      rendererRef.current = null;
    };
  }, [xml]);

  useEffect(() => {
    if (status === 'ready') rendererRef.current?.setZoom(zoom);
  }, [zoom, status]);

  // visual sync loop: reads the audio-clock position; never drives timing
  useEffect(() => {
    if (status !== 'ready') return;
    let raf = 0;
    let lastMeasure = -1;
    const frame = () => {
      const r = rendererRef.current;
      if (r) {
        const pos = engine.position();
        // the engine works in performance order (repeats unrolled); the engraving is in written order
        const measures = engine.score.measures;
        const pm = measures[measureIndexAt(measures, pos.beat)];
        const writtenBeat = pm ? writtenStartOf(pm) + (pos.beat - pm.startBeat) : pos.beat;
        r.setCursorToBeat(writtenBeat);
        const mi = pm ? writtenIndexOf(pm) : 0;
        const lp = live.current.loop;
        const wa = lp ? measures[lp.from] : undefined;
        const wb = lp ? measures[lp.to] : undefined;
        const loop = wa && wb ? { from: Math.min(writtenIndexOf(wa), writtenIndexOf(wb)), to: Math.max(writtenIndexOf(wa), writtenIndexOf(wb)) } : null;
        r.setHighlight({ current: mi, loop });
        const active = pos.state === 'playing' || pos.state === 'waiting' || pos.state === 'countin';
        if (mi !== lastMeasure) {
          lastMeasure = mi;
          if (active && live.current.follow) scrollToMeasure(r, mi);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const offRender = rendererRef.current?.onRendered(() => {
      lastMeasure = -1;
    });
    return () => {
      cancelAnimationFrame(raf);
      offRender?.();
    };
  }, [engine, status]);

  const scrollToMeasure = (r: SheetRenderer, mi: number) => {
    const box = r.getMeasureBox(mi);
    const sc = scrollRef.current;
    const host = hostRef.current;
    if (!box || !sc || !host) return;
    const top = host.offsetTop + box.y;
    const bottom = top + box.height;
    const margin = 24;
    if (top < sc.scrollTop + margin || bottom > sc.scrollTop + sc.clientHeight - margin) {
      sc.scrollTo({ top: Math.max(0, top - sc.clientHeight * 0.2), behavior: 'smooth' });
    }
  };

  const onClick = (e: React.MouseEvent) => {
    const r = rendererRef.current;
    const host = hostRef.current;
    if (!r || !host || status !== 'ready') return;
    const rect = host.getBoundingClientRect();
    const mi = r.measureAtPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (mi === null) return;
    // a written bar may be played several times: jump to the next occurrence after the playhead (else the first)
    const measures = engine.score.measures;
    const cur = measureIndexAt(measures, engine.position().beat);
    const hits = measures.filter((m) => writtenIndexOf(m) === mi);
    const target = hits.find((m) => m.index > cur) ?? hits[0];
    if (target) live.current.onMeasureClick(target.index);
  };

  return (
    <div ref={scrollRef} tabIndex={0} aria-label={tr('Sheet music (scrollable)')} className={cn('relative overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-line bg-white [scrollbar-gutter:stable]', className)}>
      {status === 'loading' && (
        <div className="absolute inset-0 z-10 bg-white/90">
          <LoadingBlock label={tr('Engraving notation…')} className="text-[#556070]" />
        </div>
      )}
      <div ref={hostRef} onClick={onClick} className="min-h-[200px] cursor-pointer" aria-label={tr('Sheet music. Click a measure to jump there.')} role="region" />
    </div>
  );
});
