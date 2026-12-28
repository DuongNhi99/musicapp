import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileMusic, Gauge, Hand, Volume2 } from 'lucide-react';
import { LyreStrings } from '@/components/music/LyreStrings';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Disclosure, Panel } from '@/components/ui/Card';
import { Slider, Toggle } from '@/components/ui/controls';
import { Kbd } from '@/components/ui/display';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { useInstrument } from '@/hooks/useInstrument';
import { useHasKeyboard, useIsMobile } from '@/hooks/useMediaQuery';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { audioEngine, gainToDb } from '@/services/audio/AudioEngine';
import { PRESET_META } from '@/services/audio/instruments/presets';
import { useAudio } from '@/stores/audioStore';
import { useLyre } from '@/stores/lyreStore';
import { useSettings } from '@/stores/settingsStore';
import { diatonicChords } from '@/utils/music/keys';
import { lyreChord, lyreStrings } from '@/utils/music/lyre';
import { pretty } from '@/utils/music/notes';
import { cn } from '@/utils/cn';
import { LoadStateBadge, StudioHeader } from '../shared/StudioHeader';
import { RecorderPanel } from '../shared/RecorderPanel';
import { useRecorder } from '../shared/useRecorder';
import { LyreSetupControls } from './LyreSetupControls';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** Computer keys → strings, lowest first: home row, then the row above, then digits. */
const STRING_KEYS = [...'asdfghjkl;', ...'qwertyuiop', ...'1234'];
/** seconds between the strings of a rolled chord */
const ROLL = 0.07;
/** how long a plucked string stays lit */
const LIT_MS = 700;

export default function LyrePage() {
  usePracticeActivity('lyre');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/lyre'), [setSetting]);

  const { size, tunedTo, mirrored, patch } = useLyre();
  const hasKeyboard = useHasKeyboard();
  const showHints = useSettings((s) => s.showKeyboardHints) && hasKeyboard;
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const isMobile = useIsMobile();
  const { instrument, loadState } = useInstrument('lyre');
  const [volume, setVolume] = useState(0.85);
  const [lit, setLit] = useState<ReadonlySet<number>>(() => new Set());
  const [lastPlayed, setLastPlayed] = useState<string | null>(null);
  const [chordIdx, setChordIdx] = useState<number | null>(null);

  const strings = useMemo(() => lyreStrings(size, tunedTo), [size, tunedTo]);
  const chords = useMemo(() => diatonicChords(tunedTo, 'major').map((d) => ({ ...d, notes: lyreChord(strings, d.chord.notes) })), [tunedTo, strings]);

  useEffect(() => {
    instrument?.setVolume(gainToDb(volume));
  }, [instrument, volume]);

  /* ----- lighting ----- */
  const timers = useRef(new Map<number, number>());
  const light = useCallback((midi: number) => {
    window.clearTimeout(timers.current.get(midi));
    setLit((p) => new Set(p).add(midi));
    timers.current.set(
      midi,
      window.setTimeout(() => {
        setLit((p) => {
          const next = new Set(p);
          next.delete(midi);
          return next;
        });
      }, LIT_MS),
    );
  }, []);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  /* ----- playing: strings ring until plucked again or damped ----- */
  const { api, capture, elapsed } = useRecorder(instrument, (e) => e.type === 'on' && light(e.midi));
  const ringing = useRef(new Set<number>());

  const sound = useCallback(
    (midi: number, velocity: number, time = audioEngine.now()) => {
      if (ringing.current.has(midi)) capture('off', midi, undefined, time);
      instrument?.noteOn(midi, velocity, time);
      capture('on', midi, velocity, time);
      ringing.current.add(midi);
    },
    [instrument, capture],
  );

  const pluck = useCallback(
    (midi: number, velocity = 0.8) => {
      void ensureStarted();
      sound(midi, velocity);
      light(midi);
      const name = strings.find((s) => s.midi === midi)?.name;
      if (name) setLastPlayed(pretty(name));
    },
    [ensureStarted, sound, light, strings],
  );

  const damp = useCallback(() => {
    instrument?.releaseAll();
    ringing.current.forEach((m) => capture('off', m));
    ringing.current.clear();
  }, [instrument, capture]);

  // a different set of strings: the old ones must not keep ringing
  useEffect(() => {
    setChordIdx(null);
    return damp;
  }, [strings, damp]);

  const rollChord = async (i: number) => {
    const c = chords[i];
    setChordIdx(i);
    setLastPlayed(tr('{symbol} chord', { symbol: pretty(c.chord.symbol) }));
    await ensureStarted();
    const t0 = audioEngine.now() + 0.02;
    c.notes.forEach((m, k) => {
      sound(m, 0.75, t0 + k * ROLL);
      audioEngine.drawAt(t0 + k * ROLL, () => light(m));
    });
  };

  useGlobalKeys({
    onDown: (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        damp();
        return;
      }
      const s = strings[STRING_KEYS.indexOf(e.key.toLowerCase())];
      if (s) pluck(s.midi);
    },
  });

  const hints = useMemo(() => (showHints ? new Map(strings.map((s, i) => [s.midi, STRING_KEYS[i].toUpperCase()])) : undefined), [showHints, strings]);
  const highlights = useMemo(() => (chordIdx === null ? undefined : new Map<number, KeyTone>(chords[chordIdx]?.notes.map((m) => [m, 'blue']))), [chordIdx, chords]);

  return (
    <div>
      <StudioHeader
        title={tr('Lyre Harp')}
        subtitle={<LoadStateBadge state={loadState} readyLabel={PRESET_META.lyre.engine} />}
        actions={
          <>
            <ButtonLink to="/tuner?mode=lyre" icon={<Gauge className="h-4 w-4" />}>
              {tr('Tune')}
            </ButtonLink>
            <ButtonLink to="/sheet?view=lyre" icon={<FileMusic className="h-4 w-4" />} title={tr('Sheet music with your lyre strings lighting up')}>
              {tr('Play from sheet music')}
            </ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <div className="card p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <LyreSetupControls />
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
                <Hand className="h-4 w-4" />
                <span className="font-mono">{lastPlayed ?? tr('Pluck a string')}</span>
              </span>
              <Button onClick={damp} title={tr('Silence all strings (Space)')}>
                {tr('Damp')}
              </Button>
            </div>
          </div>
          <LyreStrings strings={strings} activeNotes={lit} highlights={highlights} keyHints={hints} mirrored={mirrored} onPluck={pluck} minStringWidth={isMobile ? 42 : 30} height={isMobile ? 250 : 300} />
          <p className="mt-2 text-xs text-subtle">
            {tr('Drag across the strings for a glissando. Strings ring until you pluck them again or damp them.')}
            <span className="hidden desk:inline">
              {' '}
              {trx('Computer keys: {A}–{key} from the lowest string, then {Q}–{P}', { A: <Kbd>A</Kbd>, key: <Kbd>;</Kbd>, Q: <Kbd>Q</Kbd>, P: <Kbd>P</Kbd> })}
              {strings.length > 20 && (
                <>
                  {' '}
                  {trx('and {k1}–{k4}', { k1: <Kbd>1</Kbd>, k4: <Kbd>4</Kbd> })}
                </>
              )}{' '}
              {trx('· {space} damps.', { space: <Kbd>Space</Kbd> })}
            </span>
          </p>
        </div>

        <Panel title={tr('Chords in {key} major', { key: pretty(tunedTo) })}>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {chords.map((c, i) => (
              <button
                key={c.roman}
                type="button"
                onClick={() => void rollChord(i)}
                aria-pressed={chordIdx === i}
                className={cn('flex flex-col items-center rounded-xl border py-2.5', chordIdx === i ? 'border-blue bg-blue-soft' : 'border-line bg-elevated hover:border-line-strong')}
              >
                <span className="font-mono text-sm font-bold">{pretty(c.chord.symbol)}</span>
                <span className="text-2xs text-muted">{c.roman}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            {chordIdx === null ? (
              tr('Tap a chord to hear it rolled from low to high; its strings stay marked so you can play it yourself.')
            ) : (
              <>
                {trx('Notes: {notes}', { notes: <span className="font-mono text-fg">{chords[chordIdx]?.chord.notes.map(pretty).join(' – ')}</span> })}
              </>
            )}
          </p>
        </Panel>

        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          <Disclosure title={tr('Setup')} hint={mirrored ? tr('Low strings on the right') : tr('Low strings on the left')}>
            <div className="space-y-3">
              <Toggle label={tr('Low strings on the right')} checked={mirrored} onChange={(v) => patch({ mirrored: v })} description={tr('Makers string lyres both ways — match yours.')} />
              <Slider label={tr('Volume')} icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
            </div>
          </Disclosure>
          <Disclosure title={tr('Record')} hint={api.isRecording ? <span className="font-semibold text-red">{tr('● Recording')}</span> : api.isPlaying ? tr('Playing take') : tr('Save what you play')}>
            <RecorderPanel api={api} instrument="lyre" preset="lyre" elapsed={elapsed} />
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
