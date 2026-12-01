import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AudioUnsupportedError } from '@/services/audio/AudioEngine';
import { createInstrument, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import type { Instrument, LoadState } from '@/services/audio/instruments/Instrument';

/**
 * One instrument per preset, shared by every block of a lesson (so a lesson
 * with ten exercises loads the piano samples once). Created lazily, disposed
 * when the lesson page unmounts.
 */
class InstrumentBank {
  private map = new Map<InstrumentPresetId, Instrument>();
  private disposed = false;

  get(preset: InstrumentPresetId): Instrument | null {
    if (this.disposed) return null;
    let inst = this.map.get(preset);
    if (!inst) {
      try {
        inst = createInstrument(preset);
      } catch (e) {
        if (!(e instanceof AudioUnsupportedError)) console.error(e);
        return null;
      }
      this.map.set(preset, inst);
    }
    return inst;
  }

  dispose() {
    this.disposed = true;
    this.map.forEach((i) => i.dispose());
    this.map.clear();
  }
}

const BankContext = createContext<InstrumentBank | null>(null);

export function InstrumentBankProvider({ children }: { children: ReactNode }) {
  const [bank, setBank] = useState<InstrumentBank | null>(null);
  useEffect(() => {
    const b = new InstrumentBank();
    setBank(b);
    return () => b.dispose();
  }, []);
  return <BankContext.Provider value={bank}>{children}</BankContext.Provider>;
}

/** `enabled = false` skips creating the instrument (blocks with nothing to play). */
export function useBankInstrument(preset: InstrumentPresetId, enabled = true): { instrument: Instrument | null; loadState: LoadState } {
  const bank = useContext(BankContext);
  const instrument = useMemo(() => (enabled ? (bank?.get(preset) ?? null) : null), [bank, preset, enabled]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  useEffect(() => {
    if (!instrument) return;
    setLoadState(instrument.loadState);
    const off = instrument.onLoadState(setLoadState);
    return () => {
      off();
    };
  }, [instrument]);
  return { instrument, loadState };
}
