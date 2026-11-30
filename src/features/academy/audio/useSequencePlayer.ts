import { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '@/services/audio/AudioEngine';
import { ClickVoice } from '@/services/audio/ClickVoice';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { useAudio } from '@/stores/audioStore';
import type { AudioEvent } from '@/data/courses';

export interface SequenceOptions {
  instrument: Instrument;
  events: AudioEvent[];
  bpm: number;
  /** loop length in beats (defaults to end of last event, rounded up to a full beat) */
  lengthBeats?: number;
  loop?: boolean;
  countIn?: number;
  metronome?: boolean;
  beatsPerBar?: number;
}

/** Only one lesson example plays at a time. */
let stopActive: (() => void) | null = null;

export function sequenceLength(events: AudioEvent[]): number {
  return Math.ceil(events.reduce((m, e) => Math.max(m, e.beat + e.beats), 0));
}

/** Play one event at an audio-clock time (strums spread the notes like a pick). */
export function playEventAt(instrument: Instrument, e: AudioEvent, time: number, spb: number) {
  const dur = Math.max(0.08, e.beats * spb);
  const vel = e.velocity ?? 0.75;
  if (e.strum) {
    const order = e.strum === 'down' ? [...e.midi].sort((a, b) => a - b) : [...e.midi].sort((a, b) => b - a);
    order.forEach((m, i) => instrument.playNote(m, dur, time + i * 0.014, vel));
  } else instrument.playChord(e.midi, dur, time, vel);
}

/**
 * Plays a list of beat-timed events through an instrument. All notes and
 * clicks are scheduled on the audio clock by a LookaheadScheduler; the UI
 * position is derived from `audioEngine.now()` inside requestAnimationFrame.
 */
export function useSequencePlayer() {
  const [playing, setPlaying] = useState(false);
  /** position in beats (negative during count-in), null when stopped */
  const [position, setPosition] = useState<number | null>(null);
  const schedRef = useRef<LookaheadScheduler | null>(null);
  const clickRef = useRef<ClickVoice | null>(null);
  const rafRef = useRef<number>(0);
  const instRef = useRef<Instrument | null>(null);
  const stopRef = useRef<() => void>(() => undefined);

  const stop = useCallback(() => {
    schedRef.current?.stop();
    schedRef.current = null;
    cancelAnimationFrame(rafRef.current);
    instRef.current?.releaseAll();
    instRef.current = null;
    setPlaying(false);
    setPosition(null);
    if (stopActive === stopRef.current) stopActive = null;
  }, []);
  stopRef.current = stop;

  const play = useCallback(
    async (opts: SequenceOptions) => {
      stopActive?.();
      stop();
      const ok = await useAudio.getState().ensureStarted();
      if (!ok) return;
      const { instrument, events, bpm, loop = false, countIn = 0, metronome = false, beatsPerBar = 4 } = opts;
      const sorted = [...events].sort((a, b) => a.beat - b.beat);
      if (!sorted.length) return;
      const spb = 60 / bpm;
      const L = Math.max(1, opts.lengthBeats ?? sequenceLength(sorted));
      if ((metronome || countIn > 0) && !clickRef.current) clickRef.current = new ClickVoice('woodblock');
      const click = clickRef.current;
      const t0 = audioEngine.now() + 0.12 + countIn * spb;
      let nextClick = -countIn;
      let iter = 0;
      let idx = 0;

      const sched = new LookaheadScheduler((_from, to) => {
        // metronome / count-in clicks
        for (;;) {
          const t = t0 + nextClick * spb;
          if (t >= to) break;
          if (!loop && nextClick >= L) break;
          if (click && (nextClick < 0 || metronome)) {
            const inBar = ((nextClick % beatsPerBar) + beatsPerBar) % beatsPerBar;
            click.click(t, inBar === 0 ? 'accent' : 'beat');
          }
          nextClick++;
        }
        // note events
        for (;;) {
          if (!loop && iter > 0) break;
          const e = sorted[idx];
          const t = t0 + (iter * L + e.beat) * spb;
          if (t >= to) break;
          playEventAt(instrument, e, t, spb);
          idx++;
          if (idx >= sorted.length) {
            idx = 0;
            iter++;
          }
        }
      });
      schedRef.current = sched;
      instRef.current = instrument;
      sched.start();
      setPlaying(true);
      stopActive = stopRef.current;

      const endAt = t0 + L * spb + 0.3;
      let lastPos = Number.NaN;
      const frame = () => {
        const now = audioEngine.now();
        if (!loop && now >= endAt) {
          stopRef.current();
          return;
        }
        const raw = (now - t0) / spb;
        // quantize to eighth notes to keep renders cheap
        const pos = raw < 0 ? Math.floor(raw) : loop ? Math.floor((raw % L) * 2) / 2 : Math.floor(raw * 2) / 2;
        if (pos !== lastPos) {
          lastPos = pos;
          setPosition(pos);
        }
        rafRef.current = requestAnimationFrame(frame);
      };
      rafRef.current = requestAnimationFrame(frame);
    },
    [stop],
  );

  useEffect(
    () => () => {
      stopRef.current();
      clickRef.current?.dispose();
      clickRef.current = null;
    },
    [],
  );

  return { playing, position, play, stop };
}

/** Fire-and-forget: play notes now (chord) or as a short melody, on the audio clock. */
export async function playNow(instrument: Instrument | null, midis: number[], how: 'chord' | 'melody' | 'strum' = 'chord', stepSec = 0.5) {
  if (!instrument || !midis.length) return;
  const ok = await useAudio.getState().ensureStarted();
  if (!ok) return;
  const t = audioEngine.now() + 0.05;
  if (how === 'chord') instrument.playChord(midis, 1.6, t, 0.7);
  else if (how === 'strum') [...midis].sort((a, b) => a - b).forEach((m, i) => instrument.playNote(m, 2, t + i * 0.025, 0.75));
  else midis.forEach((m, i) => instrument.playNote(m, stepSec * 0.92, t + i * stepSec, 0.75));
}
