import { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '@/services/audio/AudioEngine';
import { ClickVoice } from '@/services/audio/ClickVoice';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { useAudio } from '@/stores/audioStore';
import { toast } from '@/components/feedback/toast';
import type { Playback } from './questions';
import { tr } from '@/i18n';

/**
 * Renders a question `Playback` through the shared audio engine. Every note and
 * click is scheduled on the audio clock (never with timers); the "playing"
 * flag is cleared via `audioEngine.drawAt` when the audio clock reaches the end.
 */
export function useEarPlayer(instrument: Instrument | null) {
  const clickRef = useRef<ClickVoice | null>(null);
  const tokenRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  /** index of the beat currently sounding during rhythm playback (-1 = none) */
  const [beat, setBeat] = useState(-1);

  useEffect(() => {
    const c = new ClickVoice('woodblock');
    clickRef.current = c;
    return () => {
      tokenRef.current++;
      c.dispose();
      clickRef.current = null;
    };
  }, []);

  const play = useCallback(
    async (pb: Playback) => {
      if (!instrument) return;
      const ok = await useAudio.getState().ensureStarted();
      if (!ok) {
        toast.error(tr('Audio is not available'), tr('Tap anywhere on the page and try again.'));
        return;
      }
      instrument.releaseAll();
      const token = ++tokenRef.current;
      const t0 = audioEngine.now() + 0.1;
      let end = t0;
      if (pb.kind === 'notes') {
        for (const ev of pb.events) {
          instrument.playChord(ev.midis, ev.dur, t0 + ev.at, ev.velocity ?? 0.8);
          end = Math.max(end, t0 + ev.at + ev.dur);
        }
      } else {
        const beatSec = 60 / pb.bpm;
        const eighth = beatSec / 2;
        const click = clickRef.current;
        // 4-click count-in, then quiet beat clicks under the pattern bar
        for (let i = 0; i < 8; i++) {
          const t = t0 + i * beatSec;
          click?.click(t, i < 4 ? (i === 0 ? 'accent' : 'beat') : 'sub');
          audioEngine.drawAt(t, () => {
            if (tokenRef.current === token) setBeat(i);
          });
        }
        const start = t0 + 4 * beatSec;
        let u = 0;
        for (const cell of pb.pattern.cells) {
          if (!cell.rest) instrument.playNote(pb.pitch, cell.units * eighth * 0.88, start + u * eighth, 0.85);
          u += cell.units;
        }
        end = start + 8 * eighth;
      }
      setPlaying(true);
      audioEngine.drawAt(end, () => {
        if (tokenRef.current !== token) return;
        setPlaying(false);
        setBeat(-1);
      });
    },
    [instrument],
  );

  /** Play a single note immediately (keyboard input). */
  const noteOn = useCallback(
    (midi: number, velocity: number) => {
      void useAudio.getState().ensureStarted();
      instrument?.noteOn(midi, velocity);
    },
    [instrument],
  );
  const noteOff = useCallback((midi: number) => instrument?.noteOff(midi), [instrument]);

  return { play, playing, beat, noteOn, noteOff };
}
