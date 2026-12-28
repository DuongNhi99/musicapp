import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInstrument } from '@/hooks/useInstrument';
import { audioEngine } from '@/services/audio/AudioEngine';
import { ClickVoice } from '@/services/audio/ClickVoice';
import { DrumKit } from '@/services/audio/instruments/DrumKit';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import type { InstrumentPresetId } from '@/services/audio/instruments/presets';
import { useAudio } from '@/stores/audioStore';
import { toast } from '@/components/feedback/toast';
import type { Progression } from './generate';
import { buildPlan, guitarMidi, keyboardMidi, type CompStyle, type Plan, type PlanEvent } from './playbackPlan';
import { tr } from '@/i18n';

export function compStyleFor(preset: InstrumentPresetId): CompStyle {
  if (preset === 'acoustic-guitar' || preset === 'electric-guitar' || preset === 'nylon-guitar') return 'guitar';
  if (preset === 'organ' || preset === 'strings') return 'sustain';
  return 'keys';
}

interface PlayerOptions {
  progression: Progression;
  bpm: number;
  preset: InstrumentPresetId;
  drums: boolean;
  click: boolean;
  bass: boolean;
}

interface LoopState {
  plan: Plan;
  /** audio-clock time where the current loop pass started */
  loopStart: number;
  /** plan to switch to at the next bar line (settings changed while playing) */
  pending: Plan | null;
}

/**
 * Loops a progression on the audio clock. A `LookaheadScheduler` asks for
 * every event in the next ~120 ms window; events are placed at exact
 * audio-clock times, and the chord highlight is synced with `drawAt`.
 *
 * Drum/click/bass toggles take effect immediately (checked at schedule time).
 * Changes to chords, tempo or instrument are queued and swapped in at the next
 * bar line so the groove never stutters.
 */
export function useProgressionPlayer({ progression, bpm, preset, drums, click, bass }: PlayerOptions) {
  const { instrument, loadState } = useInstrument(preset);
  const { instrument: bassInstrument } = useInstrument('bass-guitar');
  const style = compStyleFor(preset);
  const plan = useMemo(() => buildPlan(progression.chords, { bpm, genre: progression.genre, style }), [progression, bpm, style]);

  const [playing, setPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const instRef = useRef(instrument);
  const bassRef = useRef(bassInstrument);
  const togglesRef = useRef({ drums, click, bass });
  const planRef = useRef(plan);
  const loopRef = useRef<LoopState | null>(null);
  const schedRef = useRef<LookaheadScheduler | null>(null);
  const kitRef = useRef<DrumKit | null>(null);
  const clickRef = useRef<ClickVoice | null>(null);
  const runRef = useRef(0);

  instRef.current = instrument;
  bassRef.current = bassInstrument;
  togglesRef.current = { drums, click, bass };

  useEffect(() => {
    planRef.current = plan;
    if (loopRef.current) loopRef.current.pending = plan;
  }, [plan]);

  const fire = useCallback((ev: PlanEvent, time: number, run: number) => {
    const tg = togglesRef.current;
    switch (ev.kind) {
      case 'chord':
        instRef.current?.playChord(ev.notes, ev.dur, time, ev.vel, ev.spread);
        break;
      case 'bass':
        if (tg.bass) bassRef.current?.playNote(ev.midi, ev.dur, time, ev.vel);
        break;
      case 'drum':
        if (tg.drums) kitRef.current?.trigger(ev.voice, ev.vel, time);
        break;
      case 'click':
        if (tg.click) clickRef.current?.click(time, ev.level);
        break;
      case 'mark':
        audioEngine.drawAt(time, () => {
          if (runRef.current === run) setActiveIndex(ev.index);
        });
        break;
    }
  }, []);

  const onWindow = useCallback(
    (from: number, to: number, run: number) => {
      const st = loopRef.current;
      if (!st) return;
      let cursor = from;
      // Walk segment by segment: a segment ends at the loop end, or at the next
      // bar line when a new plan is waiting.
      for (let guard = 0; guard < 64 && cursor < to; guard++) {
        const p = st.plan;
        let segEnd = st.loopStart + p.loopLen;
        if (st.pending) {
          const barsIn = Math.ceil((cursor - st.loopStart) / p.barLen - 1e-9);
          segEnd = Math.min(segEnd, st.loopStart + barsIn * p.barLen);
        }
        const end = Math.min(to, segEnd);
        for (const ev of p.events) {
          const t = st.loopStart + ev.offset;
          if (t >= cursor && t < end) fire(ev, t, run);
        }
        if (end < segEnd) break;
        st.loopStart = segEnd;
        if (st.pending) {
          st.plan = st.pending;
          st.pending = null;
        }
        cursor = segEnd;
      }
    },
    [fire],
  );

  const stop = useCallback(() => {
    runRef.current++;
    schedRef.current?.stop();
    schedRef.current = null;
    loopRef.current = null;
    instRef.current?.releaseAll();
    bassRef.current?.releaseAll();
    kitRef.current?.chokeAll();
    setPlaying(false);
    setActiveIndex(-1);
  }, []);

  const play = useCallback(async () => {
    const ok = await useAudio.getState().ensureStarted();
    if (!ok) {
      toast.error(tr('Audio is blocked'), tr('Tap anywhere on the page and try again.'));
      return;
    }
    if (!kitRef.current) kitRef.current = new DrumKit();
    if (!clickRef.current) clickRef.current = new ClickVoice('woodblock');
    schedRef.current?.stop();
    const run = ++runRef.current;
    const start = audioEngine.now() + 0.12;
    loopRef.current = { plan: planRef.current, loopStart: start, pending: null };
    const sched = new LookaheadScheduler((from, to) => onWindow(from, to, run));
    schedRef.current = sched;
    sched.start(start);
    setPlaying(true);
  }, [onWindow]);

  /** Audition a single chord immediately. */
  const audition = useCallback(
    async (index: number) => {
      const c = progression.chords[index];
      if (!c) return;
      await useAudio.getState().ensureStarted();
      const notes = style === 'guitar' ? (guitarMidi(c.chord) ?? keyboardMidi(c.chord)) : keyboardMidi(c.chord);
      instRef.current?.playChord(notes, 1.6, undefined, 0.8, style === 'guitar' ? 0.025 : 0);
    },
    [progression, style],
  );

  // tear everything down on unmount
  useEffect(
    () => () => {
      runRef.current++;
      schedRef.current?.stop();
      kitRef.current?.dispose();
      clickRef.current?.dispose();
      kitRef.current = null;
      clickRef.current = null;
    },
    [],
  );

  return { playing, activeIndex, play, stop, audition, loadState, style };
}
