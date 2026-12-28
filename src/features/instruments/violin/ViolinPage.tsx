import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileMusic, Gauge, Hand, Volume2 } from 'lucide-react';
import { ViolinFingerboard } from '@/components/music/ViolinFingerboard';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { ButtonLink } from '@/components/ui/Button';
import { Disclosure, Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider } from '@/components/ui/controls';
import { Kbd } from '@/components/ui/display';
import { useGlobalKeys } from '@/hooks/useKeyboard';
import { useInstrument } from '@/hooks/useInstrument';
import { usePracticeActivity } from '@/hooks/usePracticeActivity';
import { useViolinHold } from '@/hooks/useViolinHold';
import { gainToDb } from '@/services/audio/AudioEngine';
import { PRESET_META } from '@/services/audio/instruments/presets';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import { DEFAULT_ROOTS, midiToName, pitchClass, pitchClassOfMidi, pretty } from '@/utils/music/notes';
import { SCALE_BY_ID, SCALE_TYPES, scaleNotes } from '@/utils/music/scales';
import { fingering, placeKey, placeMidi, placesInPosition, positionOffsets, VIOLIN_POSITIONS, VIOLIN_STRINGS, type ViolinPosition } from '@/utils/music/violin';
import { LoadStateBadge, StudioHeader } from '../shared/StudioHeader';
import { RecorderPanel } from '../shared/RecorderPanel';
import { useRecorder } from '../shared/useRecorder';
import { useHasKeyboard } from '@/hooks/useMediaQuery';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** One keyboard row per string, G at the bottom like the fingerboard; the first key is the open string. */
const KEY_ROWS = ['zxcvbnm,.', 'asdfghjkl', 'qwertyuio', '123456789'];

type Technique = 'violin' | 'violin-pizz';

interface Prefs {
  position: ViolinPosition['id'];
  technique: Technique;
  labels: 'fingers' | 'notes';
  root: string;
  scale: string;
}
const DEFAULTS: Prefs = { position: '1', technique: 'violin', labels: 'fingers', root: 'D', scale: 'major' };
const STORE_KEY = 'musora-violin';

function loadPrefs(): Prefs {
  try {
    const p = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<Prefs>) };
    return {
      position: VIOLIN_POSITIONS.some((x) => x.id === p.position) ? p.position : DEFAULTS.position,
      technique: p.technique === 'violin-pizz' ? p.technique : 'violin',
      labels: p.labels === 'notes' ? 'notes' : 'fingers',
      root: (DEFAULT_ROOTS as readonly string[]).includes(p.root) ? p.root : DEFAULTS.root,
      scale: p.scale === 'none' || SCALE_BY_ID[p.scale] ? p.scale : DEFAULTS.scale,
    };
  } catch {
    return DEFAULTS;
  }
}

export default function ViolinPage() {
  usePracticeActivity('violin');
  const setSetting = useSettings((s) => s.set);
  useEffect(() => setSetting('lastInstrumentRoute', '/studio/violin'), [setSetting]);

  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const patch = (p: Partial<Prefs>) => setPrefs((s) => ({ ...s, ...p }));
  useEffect(() => localStorage.setItem(STORE_KEY, JSON.stringify(prefs)), [prefs]);

  const position = VIOLIN_POSITIONS.find((p) => p.id === prefs.position)!;
  const hasKeyboard = useHasKeyboard();
  const showHints = useSettings((s) => s.showKeyboardHints) && hasKeyboard;
  const preferFlats = useSettings((s) => s.preferFlats);
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const { instrument, loadState } = useInstrument(prefs.technique);
  const [volume, setVolume] = useState(0.85);
  useEffect(() => {
    instrument?.setVolume(gainToDb(volume));
  }, [instrument, volume]);

  /* ----- playing ----- */
  const [playback, setPlayback] = useState<ReadonlySet<number>>(() => new Set());
  const { api, capture, elapsed } = useRecorder(instrument, (e) =>
    setPlayback((s) => {
      const next = new Set(s);
      if (e.type === 'on') next.add(e.midi);
      else next.delete(e.midi);
      return next;
    }),
  );
  useEffect(() => {
    if (!api.isPlaying) setPlayback(new Set());
  }, [api.isPlaying]);

  const noteOn = (midi: number) => {
    void ensureStarted();
    instrument?.noteOn(midi, 0.8);
    capture('on', midi, 0.8);
  };
  const noteOff = (midi: number) => {
    instrument?.noteOff(midi);
    capture('off', midi);
  };
  const { press, release, releaseAll, active, activeKeys } = useViolinHold(noteOn, noteOff);
  // another hand position or sound: held notes must not carry over
  useEffect(() => releaseAll, [position, instrument, releaseAll]);

  const offsets = useMemo(() => positionOffsets(position), [position]);
  useGlobalKeys({
    onDown: (e) => {
      const k = e.key.toLowerCase();
      const string = KEY_ROWS.findIndex((r) => r.includes(k));
      if (string < 0 || k.length !== 1) return;
      press(`k${k}`, { string, offset: offsets[KEY_ROWS[string].indexOf(k)] });
    },
    onUp: (e) => release(`k${e.key.toLowerCase()}`),
  });

  /* ----- what the fingerboard shows ----- */
  const scale = useMemo(() => (prefs.scale === 'none' ? null : scaleNotes(prefs.root, prefs.scale)), [prefs.root, prefs.scale]);
  const spelling = useMemo(() => new Map(scale?.map((n) => [pitchClass(n), n])), [scale]);
  const noteName = useCallback((midi: number) => spelling.get(pitchClassOfMidi(midi)) ?? midiToName(midi, preferFlats, false), [spelling, preferFlats]);
  const marks = useMemo(() => {
    const m = new Map<string, KeyTone>();
    if (!scale) return m;
    const root = pitchClass(prefs.root);
    VIOLIN_STRINGS.forEach((_, string) =>
      offsets.forEach((offset) => {
        const pc = pitchClassOfMidi(placeMidi({ string, offset }));
        if (spelling.has(pc)) m.set(placeKey(string, offset), pc === root ? 'blue' : 'muted');
      }),
    );
    return m;
  }, [scale, spelling, prefs.root, offsets]);
  const hints = useMemo(() => (showHints ? new Map(KEY_ROWS.flatMap((row, string) => offsets.map((offset, i) => [placeKey(string, offset), row[i].toUpperCase()] as const))) : undefined), [showHints, offsets]);
  const lit = useMemo(() => {
    const s = new Set(activeKeys);
    playback.forEach((midi) => {
      const p = placesInPosition(midi, position)[0];
      if (p) s.add(placeKey(p.string, p.offset));
    });
    return s;
  }, [activeKeys, playback, position]);

  const now = active.map((p) => tr('{note} · {string} string, {finger}', { note: pretty(noteName(placeMidi(p))), string: VIOLIN_STRINGS[p.string], finger: fingering(p.offset, position)?.name ?? '' })).join('  +  ');
  const bowed = prefs.technique === 'violin';

  return (
    <div>
      <StudioHeader
        title={tr('Violin')}
        subtitle={<LoadStateBadge state={loadState} readyLabel={PRESET_META[prefs.technique].engine} />}
        actions={
          <>
            <ButtonLink to="/tuner?mode=violin" icon={<Gauge className="h-4 w-4" />}>
              {tr('Tune')}
            </ButtonLink>
            <ButtonLink to="/sheet?view=violin" icon={<FileMusic className="h-4 w-4" />} title={tr('Sheet music with suggested violin fingerings')}>
              {tr('Play from sheet music')}
            </ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <div className="card p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented label={tr('Hand position')} value={prefs.position} onChange={(v) => patch({ position: v })} options={VIOLIN_POSITIONS.map((p) => ({ value: p.id, label: p.label, title: tr('{label} position', { label: p.label }) }))} />
            <Segmented
              label={tr('Technique')}
              value={prefs.technique}
              onChange={(v) => patch({ technique: v })}
              options={[
                { value: 'violin', label: tr('Bow') },
                { value: 'violin-pizz', label: tr('Pluck'), title: tr('Pizzicato') },
              ]}
            />
            <div className="ml-auto flex items-center gap-2 text-xs text-muted" aria-live="polite">
              <Hand className="h-4 w-4" />
              <span className="font-mono">{now || (bowed ? tr('Hold a string to bow it') : tr('Tap a string to pluck it'))}</span>
            </div>
          </div>
          <ViolinFingerboard position={position} marks={marks} active={lit} labels={prefs.labels} noteName={noteName} keyHints={hints} onPress={press} onRelease={release} />
          <p className="mt-2 text-xs text-subtle">
            {tr('{value} Slide to change notes (they snap to semitones); hold two strings for a double stop.', { value: bowed ? tr('A note lasts as long as you hold it, up to one 8-second bow stroke.') : tr('Notes stop when you let go.') })}
            <span className="hidden desk:inline">
              {' '}
              {trx('Computer keys: one row per string, from {Z} (open G) up to {k1} (open E).', { Z: <Kbd>Z</Kbd>, k1: <Kbd>1</Kbd> })}
            </span>
          </p>
        </div>

        <Panel title={tr('Finger chart')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Select label={tr('Key')} value={prefs.root} onChange={(v) => patch({ root: v })} options={DEFAULT_ROOTS.map((r) => ({ value: r as string, label: pretty(r) }))} />
            <Select label={tr('Scale')} value={prefs.scale} onChange={(v) => patch({ scale: v })} options={[{ value: 'none', label: tr('None (free play)') }, ...SCALE_TYPES.map((s) => ({ value: s.id, label: s.name }))]} />
            <Select
              label={tr('Dots show')}
              value={prefs.labels}
              onChange={(v) => patch({ labels: v })}
              options={[
                { value: 'fingers', label: tr('Finger numbers') },
                { value: 'notes', label: tr('Note names') },
              ]}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {scale && (
              <>
                {trx('Notes: {notes} · the key note is blue.', { notes: <span className="font-mono text-fg">{scale.map(pretty).join(' ')}</span> })}{' '}
              </>
            )}
            {tr('0 is the open string, L and H are a low or high finger, 4+ an extended 4th. Faint lines are where finger tapes go.')}
          </p>
        </Panel>

        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          <Disclosure title={tr('Volume')} hint={`${Math.round(volume * 100)}%`}>
            <Slider label={tr('Volume')} icon={<Volume2 className="h-3.5 w-3.5" />} value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(v) => `${Math.round(v * 100)}%`} />
          </Disclosure>
          <Disclosure title={tr('Record')} hint={api.isRecording ? <span className="font-semibold text-red">{tr('● Recording')}</span> : api.isPlaying ? tr('Playing take') : tr('Save what you play')}>
            <RecorderPanel api={api} instrument="violin" preset={prefs.technique} elapsed={elapsed} />
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
