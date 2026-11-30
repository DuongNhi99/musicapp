import { EMPTY_CHALLENGE } from './engine/ChallengeScorer';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { beatPosition, soundingAt } from '@/services/notation/timeline';
import type { PlaybackNote, PlaybackScore } from '@/services/notation/types';
import { SheetPlaybackEngine, type EngineStatus, type PlayState } from './engine/SheetPlaybackEngine';

/** One engine per loaded score; disposed (scheduler stopped) when the score changes or the page unmounts. */
export function useSheetEngine(score: PlaybackScore | null): SheetPlaybackEngine | null {
  const [engine, setEngine] = useState<SheetPlaybackEngine | null>(null);
  useEffect(() => {
    if (!score) {
      setEngine(null);
      return;
    }
    const e = new SheetPlaybackEngine(score);
    setEngine(e);
    return () => e.dispose();
  }, [score]);
  return engine;
}

const IDLE_STATUS: EngineStatus = { state: 'stopped', waitingFor: null, waitHits: [], stats: { prompts: 0, cleanHits: 0, wrongNotes: 0 }, challenge: EMPTY_CHALLENGE, endedAt: null };
export function useEngineStatus(engine: SheetPlaybackEngine | null): EngineStatus {
  const subscribe = useCallback((cb: () => void) => (engine ? engine.subscribe(cb) : () => undefined), [engine]);
  return useSyncExternalStore(subscribe, () => (engine ? engine.status : IDLE_STATUS));
}

export interface PlayheadView {
  state: PlayState;
  measureIndex: number;
  measureNumber: string;
  /** 1-based pass through a repeated section */
  pass: number;
  /** number of written (engraved) bars — differs from performance bars when repeats are unrolled */
  writtenCount: number;
  beat: number;
  beatsInMeasure: number;
  countInLeft: number;
  /** 0..1 through the whole score */
  progress: number;
  /** notes sounding at the playhead (score pitches, untransposed) */
  sounding: PlaybackNote[];
}

/**
 * Polls the engine position from `audioEngine.now()` in requestAnimationFrame
 * (visual only — musical timing lives in the engine's scheduler) and only
 * re-renders React when something visible changes.
 */
export function usePlayhead(engine: SheetPlaybackEngine | null): PlayheadView {
  const [view, setView] = useState<PlayheadView>(() => ({ state: 'stopped', measureIndex: 0, measureNumber: '1', pass: 1, writtenCount: 0, beat: 1, beatsInMeasure: 4, countInLeft: 0, progress: 0, sounding: [] }));
  const sigRef = useRef('');
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const score = engine.score;
    const writtenCount = new Set(score.measures.map((m) => m.writtenIndex ?? m.index)).size;
    const frame = () => {
      const pos = engine.position();
      const bp = beatPosition(score, pos.beat);
      const sounding = soundingAt(score.notes, pos.beat + 1e-4);
      const progress = score.totalBeats > 0 ? pos.beat / score.totalBeats : 0;
      const sig = `${pos.state}|${bp.measureIndex}|${bp.beat}|${pos.countInLeft}|${Math.round(progress * 200)}|${sounding.map((n) => `${n.part}.${n.staff}.${n.midi}.${n.startBeat}`).join(',')}`;
      if (sig !== sigRef.current) {
        sigRef.current = sig;
        setView({ state: pos.state, measureIndex: bp.measureIndex, measureNumber: bp.measureNumber, pass: score.measures[bp.measureIndex]?.pass ?? 1, writtenCount, beat: bp.beat, beatsInMeasure: bp.beatsInMeasure, countInLeft: pos.countInLeft, progress, sounding });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine]);
  return view;
}
