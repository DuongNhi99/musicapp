import { useEffect } from 'react';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useSettings } from '@/stores/settingsStore';
import { StudioHeader } from '../shared/StudioHeader';
import { FrettedStudio } from '../shared/FrettedStudio';

export default function BassPage() {
  usePracticeActivity('bass');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/bass'), [setSetting]);
  return (
    <div>
      <StudioHeader title="Bass" subtitle="4- and 5-string bass. Pick a tuning, play notes, overlay scales for walking lines." />
      <FrettedStudio
        kind="bass"
        instrumentId="bass"
        presets={['bass-guitar']}
        defaultTuning="bass-standard"
        tuningGroups={['bass', 'bass5']}
        fretOptions={[12, 15, 20, 24]}
        defaultFrets={15}
        withChords={false}
      />
    </div>
  );
}
