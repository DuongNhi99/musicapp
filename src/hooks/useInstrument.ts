import { useEffect, useState } from 'react';
import { AudioUnsupportedError } from '@/services/audio/AudioEngine';
import { createInstrument, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import type { Instrument, LoadState } from '@/services/audio/instruments/Instrument';

/**
 * Create an instrument for the lifetime of a component (or until the preset
 * changes). Disposes audio nodes on unmount so route changes stop sound.
 */
export function useInstrument(preset: InstrumentPresetId): { instrument: Instrument | null; loadState: LoadState } {
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');

  useEffect(() => {
    let inst: Instrument;
    try {
      inst = createInstrument(preset);
    } catch (e) {
      // unsupported audio is expected in some browsers (banner explains it); anything else is a real error
      if (!(e instanceof AudioUnsupportedError)) console.error(e);
      setLoadState('error');
      return;
    }
    setInstrument(inst);
    setLoadState(inst.loadState);
    const off = inst.onLoadState(setLoadState);
    return () => {
      off();
      inst.dispose();
      setInstrument(null);
    };
  }, [preset]);

  return { instrument, loadState };
}
