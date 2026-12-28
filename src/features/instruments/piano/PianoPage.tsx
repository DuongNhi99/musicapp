import { useEffect, useState } from 'react';
import { useInstrument } from '@/hooks/useInstrument';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { KEYBOARD_PRESETS, PRESET_META, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import { Select } from '@/components/ui/controls';
import { ButtonLink } from '@/components/ui/Button';
import { ArrowDownToLine } from 'lucide-react';
import { useSettings } from '@/stores/settingsStore';
import { LoadStateBadge, StudioHeader } from '../shared/StudioHeader';
import { PlayableKeyboard } from '../shared/PlayableKeyboard';
import { tr } from '@/i18n';

export default function PianoPage() {
  usePracticeActivity('piano');
  const setSetting = useSettings((s) => s.set);
  const [preset, setPreset] = useState<InstrumentPresetId>(() => (localStorage.getItem('musora-piano-preset') as InstrumentPresetId) || 'grand-piano');
  const { instrument, loadState } = useInstrument(preset);

  useEffect(() => {
    setSetting('lastInstrumentRoute', '/studio/piano');
  }, [setSetting]);

  useEffect(() => {
    localStorage.setItem('musora-piano-preset', preset);
  }, [preset]);

  return (
    <div>
      <StudioHeader
        title={tr('Piano & Keyboard')}
        subtitle={<LoadStateBadge state={loadState} readyLabel={PRESET_META[preset].engine} />}
        actions={
          <>
          <ButtonLink to="/sheet?view=falling" size="md" icon={<ArrowDownToLine className="h-4 w-4" />} title={tr('Play songs with falling notes, Wait and Challenge modes')}>
            {tr('Play-along songs')}
          </ButtonLink>
          <Select
            label={tr('Sound')}
            hideLabel
            className="w-48"
            value={preset}
            onChange={(v) => setPreset(v as InstrumentPresetId)}
            options={KEYBOARD_PRESETS.map((p) => ({ value: p.id, label: p.name }))}
          />
          </>
        }
      />
      <PlayableKeyboard instrument={instrument} instrumentId="piano" presetId={preset} />
    </div>
  );
}
