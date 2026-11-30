import { useEffect } from 'react';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useSettings } from '@/stores/settingsStore';
import { StudioHeader } from '../shared/StudioHeader';
import { FrettedStudio } from '../shared/FrettedStudio';

export default function GuitarPage() {
  usePracticeActivity('guitar');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/guitar'), [setSetting]);
  return (
    <div>
      <StudioHeader title="Guitar" subtitle="Tap frets to play, pick chord shapes, strum patterns or overlay scales." />
      <FrettedStudio
        kind="guitar"
        instrumentId="guitar"
        presets={['acoustic-guitar', 'electric-guitar', 'nylon-guitar']}
        defaultTuning="guitar-standard"
        tuningGroups={['guitar']}
        fretOptions={[12, 15, 19, 22, 24]}
        defaultFrets={15}
        withChords
        quickChords={['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm', 'F', 'G7', 'E7', 'A7']}
      />
    </div>
  );
}
