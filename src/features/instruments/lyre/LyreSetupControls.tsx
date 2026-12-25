import { Select } from '@/components/ui/controls';
import { useLyre } from '@/stores/lyreStore';
import { LYRE_KEYS, LYRE_MODELS, lyreRetuning } from '@/utils/music/lyre';
import { pretty } from '@/utils/music/notes';

const SIZES = LYRE_MODELS.map((m) => ({ value: m.size, label: `${m.size} strings (${m.low}–${m.high})` }));
const KEYS = LYRE_KEYS.map((k) => {
  const changed = lyreRetuning(k);
  return { value: k, label: `${pretty(k)} major${changed.length ? ` (${changed.map(pretty).join(' ')})` : ''}` };
});

/** Size + tuning of the user's lyre; the same setup is used in the studio, the tuner and the sheet player. */
export function LyreSetupControls() {
  const { size, tunedTo, patch } = useLyre();
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
      <Select label="Your lyre" className="sm:w-44" value={size} onChange={(v) => patch({ size: v })} options={SIZES} />
      <Select label="Tuned to" className="sm:w-44" value={tunedTo} onChange={(v) => patch({ tunedTo: v })} options={KEYS} />
    </div>
  );
}
