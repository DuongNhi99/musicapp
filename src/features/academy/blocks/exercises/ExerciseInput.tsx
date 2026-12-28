import { useCallback, useEffect, useRef, useState } from 'react';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { Fretboard, posKey, type FretMark } from '@/components/music/Fretboard';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import type { ExerciseSurface } from '@/data/courses';
import { SURFACE_STRING_NAMES, SURFACE_TUNING } from '@/data/courses/shapes';
import { tr } from '@/i18n';

export interface NoteInput {
  midi: number;
  string?: number;
  fret?: number;
}

/**
 * The instrument an exercise is played on: an interactive piano keyboard or a
 * fretboard. Every press sounds through the lesson instrument and is reported
 * to the exercise via `onNote` for checking.
 */
export function ExerciseInput({
  surface,
  instrument,
  range = [55, 79],
  frets = 5,
  onNote,
  onNoteOff,
  highlights,
  marks,
  focusMidi,
  noteLabels,
}: {
  surface: ExerciseSurface;
  instrument: Instrument | null;
  range?: [number, number];
  frets?: number;
  onNote: (n: NoteInput) => void;
  onNoteOff?: (midi: number) => void;
  highlights?: ReadonlyMap<number, KeyTone>;
  marks?: ReadonlyMap<string, FretMark>;
  focusMidi?: number;
  noteLabels?: 'none' | 'marked' | 'all';
}) {
  const preferFlats = useSettings((s) => s.preferFlats);
  const showLabels = useSettings((s) => s.showNoteLabels);
  const [active, setActive] = useState<Set<number>>(() => new Set());
  const [activePos, setActivePos] = useState<Set<string>>(() => new Set());
  const onNoteRef = useRef(onNote);
  onNoteRef.current = onNote;
  const offRef = useRef(onNoteOff);
  offRef.current = onNoteOff;
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const noteOn = useCallback(
    (midi: number, velocity: number) => {
      void useAudio.getState().ensureStarted();
      instrument?.noteOn(midi, velocity);
      setActive((s) => new Set(s).add(midi));
      onNoteRef.current({ midi });
    },
    [instrument],
  );
  const noteOff = useCallback(
    (midi: number) => {
      instrument?.noteOff(midi);
      setActive((s) => {
        const n = new Set(s);
        n.delete(midi);
        return n;
      });
      offRef.current?.(midi);
    },
    [instrument],
  );

  if (surface === 'piano') {
    return (
      <PianoKeyboard
        startMidi={range[0]}
        endMidi={range[1]}
        activeNotes={active}
        highlights={highlights}
        labels={showLabels ? 'c' : 'none'}
        preferFlats={preferFlats}
        onNoteOn={noteOn}
        onNoteOff={noteOff}
        height={150}
        minWhiteWidth={30}
        focusMidi={focusMidi}
        ariaLabel={tr('Exercise piano — play here')}
      />
    );
  }

  return (
    <Fretboard
      tuning={SURFACE_TUNING[surface]}
      frets={frets}
      marks={marks}
      active={activePos}
      noteLabels={noteLabels ?? 'marked'}
      preferFlats={preferFlats}
      stringNames={SURFACE_STRING_NAMES[surface]}
      ariaLabel={tr('Exercise fretboard — tap a string and fret')}
      onPlay={(s, f, midi) => {
        void useAudio.getState().ensureStarted();
        instrument?.playNote(midi, 1.6, undefined, 0.8);
        const k = posKey(s, f);
        setActivePos((p) => new Set(p).add(k));
        // visual flash only (not a musical clock)
        timers.current.push(
          window.setTimeout(() => {
            setActivePos((p) => {
              const n = new Set(p);
              n.delete(k);
              return n;
            });
          }, 220),
        );
        onNoteRef.current({ midi, string: s, fret: f });
      }}
    />
  );
}
