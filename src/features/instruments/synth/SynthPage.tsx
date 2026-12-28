import { useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import { RotateCcw } from 'lucide-react';
import { Instrument } from '@/services/audio/instruments/Instrument';
import { audioEngine } from '@/services/audio/AudioEngine';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useSettings } from '@/stores/settingsStore';
import { Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { Button } from '@/components/ui/Button';
import { StudioHeader } from '../shared/StudioHeader';
import { PlayableKeyboard } from '../shared/PlayableKeyboard';
import { tr } from '@/i18n';

type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square';

interface SynthParams {
  wave: Wave;
  unison: number; // 1 = single oscillator, >1 = "fat" detuned voices
  detune: number; // cents spread for unison
  cutoff: number; // Hz
  resonance: number;
  envAmount: number; // filter envelope in octaves
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  delay: number; // wet 0..1
  glideOctave: number; // transpose in octaves
}

const PRESETS: Record<string, { name: string; params: SynthParams }> = {
  pad: { name: tr('Warm pad'), params: { wave: 'sawtooth', unison: 3, detune: 22, cutoff: 900, resonance: 1, envAmount: 1.5, attack: 0.6, decay: 0.8, sustain: 0.8, release: 1.8, delay: 0.25, glideOctave: 0 } },
  lead: { name: tr('Bright lead'), params: { wave: 'square', unison: 1, detune: 0, cutoff: 2400, resonance: 4, envAmount: 2.5, attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.3, delay: 0.2, glideOctave: 0 } },
  pluck: { name: tr('Pluck'), params: { wave: 'sawtooth', unison: 1, detune: 0, cutoff: 400, resonance: 3, envAmount: 4, attack: 0.002, decay: 0.22, sustain: 0, release: 0.25, delay: 0.3, glideOctave: 0 } },
  bass: { name: tr('Sub bass'), params: { wave: 'triangle', unison: 1, detune: 0, cutoff: 700, resonance: 1, envAmount: 1.2, attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.15, delay: 0, glideOctave: -1 } },
  chip: { name: tr('Chiptune'), params: { wave: 'square', unison: 1, detune: 0, cutoff: 8000, resonance: 0.5, envAmount: 0, attack: 0.001, decay: 0.1, sustain: 0.5, release: 0.05, delay: 0.1, glideOctave: 0 } },
  bell: { name: tr('Glass bell'), params: { wave: 'sine', unison: 2, detune: 8, cutoff: 6000, resonance: 0.8, envAmount: 0, attack: 0.002, decay: 1.4, sustain: 0, release: 1.2, delay: 0.35, glideOctave: 1 } },
};

const WAVE_LABEL: Record<Wave, string> = { sine: tr('sine'), triangle: tr('triangle'), sawtooth: tr('saw'), square: tr('square') };

function oscillatorOptions(p: SynthParams) {
  return p.unison > 1 ? { type: `fat${p.wave}` as const, count: p.unison, spread: p.detune } : { type: p.wave };
}

export default function SynthPage() {
  usePracticeActivity('synth');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/synth'), [setSetting]);

  const [presetId, setPresetId] = useState('pad');
  const [params, setParams] = useState<SynthParams>(PRESETS.pad.params);
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const polyRef = useRef<Tone.PolySynth<Tone.MonoSynth> | null>(null);
  const delayRef = useRef<Tone.FeedbackDelay | null>(null);

  useEffect(() => {
    if (!audioEngine.supported) return; // page stays usable; the audio banner explains
    let poly: Tone.PolySynth<Tone.MonoSynth>;
    let delay: Tone.FeedbackDelay;
    let inst: Instrument;
    try {
      poly = new Tone.PolySynth(Tone.MonoSynth, { volume: -16 });
      delay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.3, wet: 0.2 });
      inst = new Instrument({ id: 'synth', name: tr('Synth'), source: poly, chain: [delay], reverbSend: 0.12, maxPolyphony: 16 });
    } catch (e) {
      console.warn('[audio] synth unavailable', e);
      return;
    }
    polyRef.current = poly;
    delayRef.current = delay;
    setInstrument(inst);
    return () => {
      inst.dispose();
      polyRef.current = null;
    };
  }, []);

  // push parameters to the live synth
  useEffect(() => {
    const poly = polyRef.current;
    if (!poly) return;
    poly.set({
      oscillator: oscillatorOptions(params) as Tone.MonoSynthOptions['oscillator'],
      filter: { type: 'lowpass', Q: params.resonance, rolloff: -24 },
      filterEnvelope: { baseFrequency: params.cutoff, octaves: params.envAmount, attack: Math.max(0.001, params.attack * 0.6), decay: params.decay, sustain: 0.4, release: params.release },
      envelope: { attack: params.attack, decay: params.decay, sustain: params.sustain, release: params.release },
      detune: params.glideOctave * 1200,
    });
    if (delayRef.current) delayRef.current.wet.rampTo(params.delay, 0.05);
  }, [params, instrument]);

  const set = <K extends keyof SynthParams>(k: K, v: SynthParams[K]) => setParams((p) => ({ ...p, [k]: v }));

  const controls = useMemo(
    () => (
      <Panel
        title={tr('Synth engine')}
        action={
          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setParams(PRESETS[presetId].params)}>
            {tr('Reset')}
          </Button>
        }
      >
        <div className="space-y-3">
          <Segmented label={tr('Waveform')} value={params.wave} onChange={(v) => set('wave', v)} options={(['sine', 'triangle', 'sawtooth', 'square'] as Wave[]).map((w) => ({ value: w, label: WAVE_LABEL[w] }))} fullWidth size="sm" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Slider label={tr('Voices')} value={params.unison} min={1} max={5} onChange={(v) => set('unison', v)} />
            <Slider label={tr('Detune')} value={params.detune} min={0} max={50} onChange={(v) => set('detune', v)} format={(v) => `${v}¢`} disabled={params.unison === 1} />
            <Slider label={tr('Cutoff')} value={params.cutoff} min={80} max={8000} step={10} onChange={(v) => set('cutoff', v)} format={(v) => `${v} Hz`} />
            <Slider label={tr('Resonance')} value={params.resonance} min={0.1} max={12} step={0.1} onChange={(v) => set('resonance', v)} format={(v) => v.toFixed(1)} />
            <Slider label={tr('Filter env')} value={params.envAmount} min={0} max={6} step={0.1} onChange={(v) => set('envAmount', v)} format={(v) => tr('{v} oct', { v: v.toFixed(1) })} />
            <Slider label={tr('Octave')} value={params.glideOctave} min={-2} max={2} onChange={(v) => set('glideOctave', v)} format={(v) => (v > 0 ? `+${v}` : `${v}`)} />
            <Slider label={tr('Attack')} value={params.attack} min={0.001} max={2} step={0.001} onChange={(v) => set('attack', v)} format={(v) => `${(v * 1000).toFixed(0)} ms`} />
            <Slider label={tr('Decay')} value={params.decay} min={0.01} max={3} step={0.01} onChange={(v) => set('decay', v)} format={(v) => `${v.toFixed(2)} s`} />
            <Slider label={tr('Sustain')} value={params.sustain} min={0} max={1} step={0.01} onChange={(v) => set('sustain', v)} format={(v) => `${Math.round(v * 100)}%`} />
            <Slider label={tr('Release')} value={params.release} min={0.01} max={4} step={0.01} onChange={(v) => set('release', v)} format={(v) => `${v.toFixed(2)} s`} />
            <Slider label={tr('Delay mix')} value={params.delay} min={0} max={0.8} step={0.01} onChange={(v) => set('delay', v)} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </div>
      </Panel>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, presetId],
  );

  return (
    <div>
      <StudioHeader
        title={tr('Synthesizer')}
        subtitle={tr('Polyphonic subtractive synth — oscillator → resonant low-pass filter → amp envelope → delay.')}
        actions={
          <Select
            label={tr('Preset')}
            hideLabel
            className="w-44"
            value={presetId}
            onChange={(id) => {
              setPresetId(id);
              setParams(PRESETS[id].params);
            }}
            options={Object.entries(PRESETS).map(([id, p]) => ({ value: id, label: p.name }))}
          />
        }
      />
      <PlayableKeyboard instrument={instrument} instrumentId="synth" presetId={presetId} extraControls={controls} defaultRange="25" />
    </div>
  );
}
