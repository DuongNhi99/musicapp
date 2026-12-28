import { useEffect } from 'react';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useSettings } from '@/stores/settingsStore';
import { Gauge, Headphones } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { StudioHeader } from '../shared/StudioHeader';
import { FrettedStudio } from '../shared/FrettedStudio';
import { tr } from '@/i18n';

export default function GuitarPage() {
  usePracticeActivity('guitar');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/guitar'), [setSetting]);
  return (
    <div>
      <StudioHeader
        title={tr('Guitar')}
        subtitle={tr('Pick a chord and strum, or tap any fret.')}
        switcher={false}
        actions={
          <>
            <ButtonLink to="/tuner" size="sm" icon={<Gauge className="h-4 w-4" />}>
              {tr('Tune')}
            </ButtonLink>
            <ButtonLink to="/backing-tracks" size="sm" icon={<Headphones className="h-4 w-4" />}>
              {tr('Jam')}
            </ButtonLink>
          </>
        }
      />
      <FrettedStudio
        kind="guitar"
        instrumentId="guitar"
        presets={['nylon-guitar', 'acoustic-guitar', 'electric-guitar']}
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
