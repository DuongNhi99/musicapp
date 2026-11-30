import { useEffect, useRef, useState } from 'react';
import { backingTrackService } from '@/services/backing-tracks/BackingTrackService';
import { beatInfoAt, chordIndexAt } from '@/services/backing-tracks/timing';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { useBackingTrackPlayer } from './useBackingTrackPlayer';

/**
 * Calls `cb(position)` every animation frame while playing. The position is
 * read from the audio clock (output-latency compensated), never from timers.
 */
export function usePlayheadFrame(cb: (pos: number) => void) {
  const ref = useRef(cb);
  ref.current = cb;
  const isPlaying = useBackingTrackPlayer((s) => s.isPlaying);
  const storePos = useBackingTrackPlayer((s) => s.position);
  useEffect(() => {
    if (!isPlaying) {
      ref.current(backingTrackService.getPosition());
      return;
    }
    let raf = 0;
    const loop = () => {
      ref.current(backingTrackService.getDisplayPosition());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, storePos]);
}

export interface BeatClock {
  bar: number;
  beat: number;
  chordIdx: number;
}

/** Bar / beat / chord synced to the audio clock; re-renders only when one of them changes. */
export function useBeatClock(track: BackingTrack | null): BeatClock {
  const [clock, setClock] = useState<BeatClock>({ bar: 0, beat: 0, chordIdx: 0 });
  const last = useRef(clock);
  usePlayheadFrame((pos) => {
    if (!track) return;
    const b = beatInfoAt(track, pos);
    const c = chordIndexAt(track, pos);
    const l = last.current;
    if (b.bar !== l.bar || b.beat !== l.beat || c !== l.chordIdx) {
      last.current = { bar: b.bar, beat: b.beat, chordIdx: c };
      setClock(last.current);
    }
  });
  return clock;
}
