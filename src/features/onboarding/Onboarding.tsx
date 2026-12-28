import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Piano, Guitar, Drum, Mic, GraduationCap, Volume2, ArrowRight, Check } from 'lucide-react';
import { useSettings, type FocusInstrument, type SkillLevel } from '@/stores/settingsStore';
import { useAudio } from '@/stores/audioStore';
import { audioBus } from '@/services/audio/audioBus';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Segmented, Slider } from '@/components/ui/controls';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { cn } from '@/utils/cn';
import { LANGUAGES, tr } from '@/i18n';

const INSTRUMENTS: { value: FocusInstrument; label: string; icon: typeof Piano }[] = [
  { value: 'guitar', label: tr('Guitar'), icon: Guitar },
  { value: 'piano', label: tr('Piano'), icon: Piano },
  { value: 'bass', label: tr('Bass'), icon: Guitar },
  { value: 'ukulele', label: tr('Ukulele'), icon: Guitar },
  { value: 'lyre', label: tr('Lyre'), icon: Lyre },
  { value: 'violin', label: tr('Violin'), icon: Violin },
  { value: 'drums', label: tr('Drums'), icon: Drum },
  { value: 'voice', label: tr('Voice'), icon: Mic },
];
const LEVELS: SkillLevel[] = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'];

/** First-run setup in two steps: instrument + level, then goal + audio check. The name is optional and lives in Settings. */
export function Onboarding() {
  const done = useSettings((s) => s.onboardingDone);
  const patch = useSettings((s) => s.patch);
  const language = useSettings((s) => s.language);
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<FocusInstrument>('guitar');
  const [level, setLevel] = useState<SkillLevel>('Beginner');
  const [goal, setGoal] = useState(15);
  const [heard, setHeard] = useState(false);

  if (done) return null;

  const finish = (dest?: string) => {
    patch({ focusInstrument: focus, skillLevel: level, dailyGoalMinutes: goal, onboardingDone: true, lastInstrumentRoute: focus === 'drums' ? '/studio/drums' : focus === 'voice' || focus === 'other' ? '/studio/guitar' : `/studio/${focus}` });
    if (dest) navigate(dest);
  };

  const testSound = async () => {
    const ok = await ensureStarted();
    if (!ok) return;
    // loaded on demand so Tone.js stays out of the initial bundle
    const [Tone, engine] = await Promise.all([import('tone'), audioBus.loadEngine()]);
    const synth = new Tone.PolySynth(Tone.Synth, { envelope: { attack: 0.01, decay: 0.3, sustain: 0.2, release: 0.6 }, volume: -12 }).connect(engine.master);
    const t = Tone.now();
    ['C4', 'E4', 'G4', 'C5'].forEach((n, i) => synth.triggerAttackRelease(n, 0.3, t + i * 0.12));
    window.setTimeout(() => synth.dispose(), 2000);
    setHeard(true);
  };

  const steps = [
    <div key="1" className="space-y-4">
      <Segmented label={tr('Language')} size="sm" value={language} onChange={(v) => patch({ language: v })} options={LANGUAGES} />
      <p className="text-sm text-muted">{tr('Chords, lessons, a tuner and jam tracks — all in your browser. Your data stays on this device.')}</p>
      <div>
        <p className="mb-2 text-sm font-semibold">{tr('Main instrument')}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {INSTRUMENTS.map((i) => (
            <button key={i.value} type="button" onClick={() => setFocus(i.value)} aria-pressed={focus === i.value} className={cn('flex flex-col items-center gap-1 rounded-xl border p-3 text-sm font-semibold', focus === i.value ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated')}>
              <i.icon className="h-5 w-5" />
              {i.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">{tr('Experience')}</p>
        <div className="flex flex-wrap gap-1.5">
          {LEVELS.map((l) => (
            <button key={l} type="button" onClick={() => setLevel(l)} aria-pressed={level === l} className={cn('h-tap-sm rounded-lg border px-3 text-xs font-bold', level === l ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated')}>
              {tr(l)}
            </button>
          ))}
        </div>
      </div>
    </div>,
    <div key="2" className="space-y-4">
      <Slider label={tr('Daily practice goal')} value={goal} min={5} max={60} step={5} onChange={setGoal} format={(v) => tr('{v} min', { v })} />
      <p className="text-xs text-muted">{tr("Only active practice counts — time when you're actually playing notes, running the metronome, tuning or training. Leaving a page open doesn't.")}</p>
      <div className="rounded-xl border border-line bg-elevated p-3">
        <p className="text-sm font-semibold">{tr('Sound check')}</p>
        <p className="mb-2 text-xs text-muted">{tr('Browsers block audio until you interact. Tap to enable and hear a short chord.')}</p>
        <Button onClick={testSound} icon={heard ? <Check className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />} variant={heard ? 'blue' : 'secondary'}>
          {heard ? tr('Audio enabled') : tr('Play test sound')}
        </Button>
      </div>
    </div>,
  ];

  const titles = [tr('Welcome to MUSORA'), tr('Set your daily goal')];
  const last = step === steps.length - 1;

  return (
    <Modal
      open
      onClose={() => finish()}
      title={titles[step]}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1" aria-label={tr('Step {step} of {count}', { step: step + 1, count: steps.length })}>
            {steps.map((_, i) => (
              <span key={i} className={cn('h-1.5 w-6 rounded-full', i <= step ? 'bg-amber' : 'bg-elevated-2')} />
            ))}
          </div>
          <div className="flex flex-1 flex-wrap justify-end gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                {tr('Back')}
              </Button>
            )}
            {last ? (
              <>
                <Button onClick={() => finish('/learn')} icon={<GraduationCap className="h-4 w-4" />}>
                  {tr('Browse courses')}
                </Button>
                <Button variant="primary" onClick={() => finish(focus === 'voice' || focus === 'other' ? '/tuner' : focus === 'drums' ? '/studio/drums' : `/studio/${focus}`)}>
                  {tr('Start playing')}
                </Button>
              </>
            ) : (
              <Button variant="primary" icon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep(step + 1)}>
                {tr('Next')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {steps[step]}
    </Modal>
  );
}
