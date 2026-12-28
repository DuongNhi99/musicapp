import { useEffect } from 'react';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useSettings } from '@/stores/settingsStore';
import { StudioHeader } from '../shared/StudioHeader';
import { FrettedStudio } from '../shared/FrettedStudio';
import { tr } from '@/i18n';

export default function UkulelePage() {
  usePracticeActivity('ukulele');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/ukulele'), [setSetting]);
  return (
    <div>
      <StudioHeader title={tr('Ukulele')} subtitle={tr('Re-entrant G C E A by default. Chord shapes are generated for the selected tuning.')} />
      <FrettedStudio
        kind="ukulele"
        instrumentId="ukulele"
        presets={['ukulele', 'nylon-guitar']}
        defaultTuning="ukulele-standard"
        tuningGroups={['ukulele']}
        fretOptions={[12, 15, 18]}
        defaultFrets={12}
        withChords
        quickChords={['C', 'G', 'Am', 'F', 'D', 'Em', 'A', 'G7', 'C7', 'Dm']}
      />
    </div>
  );
}
