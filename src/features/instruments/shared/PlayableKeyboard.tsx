import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Footprints, Volume2 } from 'lucide-react';
import { PianoKeyboard } from '@/components/music/PianoKeyboard';
import { Segmented, Select, Slider, Toggle } from '@/components/ui/controls';
import { IconButton, Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Kbd } from '@/components/ui/display';
import { detectChord } from '@/utils/music/chords';
import { midiToName, pretty } from '@/utils/music/notes';
import { useSettings } from '@/stores/settingsStore';
import { useAudio } from '@/stores/audioStore';
import { gainToDb } from '@/services/audio/AudioEngine';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { keyHintsFor, useComputerPiano } from './useComputerPiano';
import { useRecorder } from './useRecorder';
import { RecorderPanel } from './RecorderPanel';
import { useHasKeyboard, useIsMobile } from '@/hooks/useMediaQuery';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export type KeyRange = '25' | '49' | '61' | '88';

const RANGES: Record<KeyRange, { octaves: number; label: string }> = {
  '25': { octaves: 2, label: tr('25 keys') },
  '49': { octaves: 4, label: tr('49 keys') },
  '61': { octaves: 5, label: tr('61 keys') },
  '88': { octaves: 7.25, label: tr('88 keys') },
};

/** Visible range for a key count, anchored at a starting C. */
function rangeFor(size: KeyRange, startC: number): [number, number] {
  if (size === '88') return [21, 108];
  const oct = RANGES[size].octaves;
  return [startC, startC + oct * 12];
}

/**
 * Full playable keyboard workspace: range/octave, computer keys, sustain,
 * volume, pressed-note & chord readout, recorder. Used by Piano and Synth.
 */
export function PlayableKeyboard({ instrument, instrumentId, presetId, extraControls, defaultRange = '49' }: { instrument: Instrument | null; instrumentId: string; presetId: string; extraControls?: ReactNode; defaultRange?: KeyRange }) {
  const isMobile = useIsMobile();
  const hasKeyboard = useHasKeyboard();
  const preferFlats = useSettings((s) => s.preferFlats);
  const showHints = useSettings((s) => s.showKeyboardHints) && hasKeyboard;
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [size, setSize] = useState<KeyRange>(isMobile ? '25' : defaultRange);
  const [startC, setStartC] = useState(36); // C2
  const [kbOctave, setKbOctave] = useState(4); // computer keys start at C4
  const [volume, setVolume] = useState(0.85);
  const [sustainLatch, setSustainLatch] = useState(false);
  const [sustainHeld, setSustainHeld] = useState(false);
  const [labels, setLabels] = useState<'none' | 'c' | 'all'>('c');
  const [active, setActive] = useState<Set<number>>(new Set());
  const playbackLit = useRef(new Set<number>());

  const baseMidi = (kbOctave + 1) * 12;
  // 25 keys follow the computer-keyboard octave; larger sizes have their own window.
  const [keyboardLo, keyboardHi] = size === '25' ? [baseMidi, baseMidi + 24] : rangeFor(size, startC);

  useEffect(() => {
    instrument?.setVolume(gainToDb(volume));
  }, [instrument, volume]);

  const sustainOn = sustainLatch || sustainHeld;
  useEffect(() => {
    instrument?.setSustain(sustainOn);
  }, [instrument, sustainOn]);

  const light = useCallback((midi: number, on: boolean) => {
    setActive((prev) => {
      const next = new Set(prev);
      if (on) next.add(midi);
      else next.delete(midi);
      return next;
    });
  }, []);

  const { api, capture, elapsed } = useRecorder(instrument, (e) => {
    if (e.type === 'on') playbackLit.current.add(e.midi);
    else playbackLit.current.delete(e.midi);
    light(e.midi, e.type === 'on');
  });

  const noteOn = useCallback(
    (midi: number, velocity = 0.8) => {
      if (midi < 21 || midi > 108) return;
      void ensureStarted();
      instrument?.noteOn(midi, velocity);
      capture('on', midi, velocity);
      light(midi, true);
    },
    [instrument, capture, light, ensureStarted],
  );

  const noteOff = useCallback(
    (midi: number) => {
      instrument?.noteOff(midi);
      capture('off', midi);
      light(midi, false);
    },
    [instrument, capture, light],
  );

  const shiftOctave = useCallback(
    (d: number) => {
      setKbOctave((o) => Math.max(1, Math.min(6, o + d)));
      if (size !== '88') setStartC((c) => Math.max(24, Math.min(108 - RANGES[size].octaves * 12, c + d * 12)));
    },
    [size],
  );

  useComputerPiano({ baseMidi, onNoteOn: (m) => noteOn(m, 0.8), onNoteOff: noteOff, onOctave: shiftOctave, onSustain: setSustainHeld });

  const hints = useMemo(() => (showHints ? keyHintsFor(baseMidi) : undefined), [showHints, baseMidi]);
  const sounding = [...active].sort((a, b) => a - b);
  const recentChord = detectChord(sounding, preferFlats);

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden p-3 sm:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <div className="min-w-0 flex-1 rounded-xl sm:flex-none border border-line bg-elevated px-3 py-2" aria-live="polite">
              <div className="text-3xs font-bold uppercase tracking-wider text-subtle">{tr('Notes')}</div>
              <div className="h-6 truncate font-mono text-sm font-semibold">{sounding.length ? sounding.map((m) => pretty(midiToName(m, preferFlats))).join(' ') : '—'}</div>
            </div>
            <div className="flex-1 rounded-xl border border-line bg-elevated px-3 py-2 sm:flex-none" aria-live="polite">
              <div className="text-3xs font-bold uppercase tracking-wider text-subtle">{tr('Chord')}</div>
              <div className="h-6 min-w-[4rem] font-mono text-sm font-bold text-amber">{recentChord ? pretty(recentChord) : '—'}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <IconButton label={tr('Octave down (Z)')} variant="secondary" onClick={() => shiftOctave(-1)} disabled={size === '88' && kbOctave <= 1}>
              <ChevronLeft className="h-5 w-5" />
            </IconButton>
            <span className="min-w-[4.5rem] flex-1 text-center font-mono text-xs text-muted sm:flex-none">{tr('Keys C{kbOctave}', { kbOctave })}</span>
            <IconButton label={tr('Octave up (X)')} variant="secondary" onClick={() => shiftOctave(1)}>
              <ChevronRight className="h-5 w-5" />
            </IconButton>
            <Button
              variant={sustainOn ? 'primary' : 'secondary'}
              icon={<Footprints className="h-4 w-4" />}
              onClick={() => setSustainLatch((s) => !s)}
              aria-pressed={sustainOn}
              title={tr('Sustain pedal (hold Space, or click to latch)')}
            >
              {tr('Sustain')}
            </Button>
          </div>
        </div>
        <PianoKeyboard
          startMidi={keyboardLo}
          endMidi={keyboardHi}
          activeNotes={active}
          labels={labels}
          keyHints={hints}
          preferFlats={preferFlats}
          onNoteOn={noteOn}
          onNoteOff={noteOff}
          height={isMobile ? 200 : 210}
          minWhiteWidth={isMobile ? 44 : 30}
          focusMidi={baseMidi}
        />
        <p className="mt-2 hidden text-xs text-subtle desk:block">
          {trx('Computer keys: {A}–{key} play notes ({W} {E} {T} {Y} {U} black keys) · {Z}/{X} octave · hold {space} for sustain. Press lower on a key to play louder.', { A: <Kbd>A</Kbd>, key: <Kbd>'</Kbd>, W: <Kbd>W</Kbd>, E: <Kbd>E</Kbd>, T: <Kbd>T</Kbd>, Y: <Kbd>Y</Kbd>, U: <Kbd>U</Kbd>, Z: <Kbd>Z</Kbd>, X: <Kbd>X</Kbd>, space: <Kbd>Space</Kbd> })}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title={tr('Keyboard')}>
          <div className="space-y-3">
            <Segmented label={tr('Keyboard size')} value={size} onChange={setSize} options={(Object.keys(RANGES) as KeyRange[]).map((k) => ({ value: k, label: k }))} fullWidth />
            <Select label={tr('Note labels')} value={labels} onChange={setLabels} options={[{ value: 'c', label: tr('C notes only') }, { value: 'all', label: tr('All notes') }, { value: 'none', label: tr('Hidden') }]} />
            <Slider label={tr('Volume')} icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
            <Toggle label={tr('Sustain latch')} checked={sustainLatch} onChange={setSustainLatch} description={tr('Same as holding the Space bar')} />
          </div>
        </Panel>
        {extraControls}
        <RecorderPanel api={api} instrument={instrumentId} preset={presetId} elapsed={elapsed} />
      </div>
    </div>
  );
}
