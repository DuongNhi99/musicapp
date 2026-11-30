import { useMemo } from 'react';
import { useGlobalKeys } from '@/hooks/useKeyboard';

/** Computer-keyboard → semitone offset from the base C (two rows, ~1.5 octaves). */
export const KEY_TO_OFFSET: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
  k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17,
};

export function keyHintsFor(baseMidi: number): Map<number, string> {
  const m = new Map<number, string>();
  Object.entries(KEY_TO_OFFSET).forEach(([k, off]) => m.set(baseMidi + off, k.toUpperCase()));
  return m;
}

/**
 * Play an instrument from the computer keyboard:
 * A W S E D F T G Y H U J K … = chromatic notes from `baseMidi`,
 * Z / X = octave down / up, Space = sustain pedal (hold).
 * Ignored while typing in inputs (see useGlobalKeys).
 */
export function useComputerPiano(opts: {
  baseMidi: number;
  onNoteOn: (midi: number) => void;
  onNoteOff: (midi: number) => void;
  onOctave?: (delta: number) => void;
  onSustain?: (down: boolean) => void;
  enabled?: boolean;
}) {
  const held = useMemo(() => new Map<string, number>(), []);
  useGlobalKeys(
    {
      onDown: (e) => {
        const k = e.key.toLowerCase();
        if (k === 'z' || k === 'x') {
          opts.onOctave?.(k === 'z' ? -1 : 1);
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          opts.onSustain?.(true);
          return;
        }
        const off = KEY_TO_OFFSET[k];
        if (off === undefined || held.has(k)) return;
        const midi = opts.baseMidi + off;
        held.set(k, midi);
        opts.onNoteOn(midi);
      },
      onUp: (e) => {
        const k = e.key.toLowerCase();
        if (e.code === 'Space') {
          opts.onSustain?.(false);
          return;
        }
        const midi = held.get(k);
        if (midi === undefined) return;
        held.delete(k);
        opts.onNoteOff(midi);
      },
    },
    opts.enabled !== false,
  );
}
