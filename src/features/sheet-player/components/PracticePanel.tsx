import { useState } from 'react';
import { RotateCcw, Sparkles, Target } from 'lucide-react';
import { SIGHT_LEVELS, type SightLevel } from '@/services/notation/sightReading';
import { measureLabel } from '@/services/notation/repeats';
import { Panel } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/display';
import { Segmented, Select, Slider, Stepper, Toggle } from '@/components/ui/controls';
import { KEYBOARD_PRESETS, PRESET_META, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import type { LoadState } from '@/services/audio/instruments/Instrument';
import type { MeasureInfo } from '@/services/notation/types';
import { midiToName } from '@/utils/music/notes';
import type { EngineStatus } from '../engine/SheetPlaybackEngine';
import type { PracticeMode } from '../prefs';
import { MODE_INFO, type PlayerSettings, type TrackOption } from '../settings';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

const SOUND_OPTIONS: { value: InstrumentPresetId; label: string }[] = [
  ...KEYBOARD_PRESETS.map((p) => ({ value: p.id, label: p.name })),
  ...(['acoustic-guitar', 'nylon-guitar', 'electric-guitar', 'bass-guitar', 'lyre', 'violin'] as const).map((id) => ({ value: id, label: PRESET_META[id].name })),
];

interface PracticePanelProps {
  settings: PlayerSettings;
  onChange: (patch: Partial<PlayerSettings>) => void;
  onMode: (mode: PracticeMode) => void;
  measures: MeasureInfo[];
  currentMeasure: number;
  tracks: TrackOption[];
  originalBpm: number;
  effectiveBpm: number;
  status: EngineStatus;
  onResetStats: () => void;
  preset: InstrumentPresetId;
  onPreset: (p: InstrumentPresetId) => void;
  loadState: LoadState;
  onSightReading: (level: SightLevel) => void;
  /** level of the currently loaded generated piece, if any */
  sightLevel?: SightLevel;
}

export function PracticePanel({ settings: s, onChange, onMode, measures, currentMeasure, tracks, originalBpm, effectiveBpm, status, onResetStats, preset, onPreset, loadState, onSightReading, sightLevel }: PracticePanelProps) {
  const [level, setLevel] = useState<SightLevel>(sightLevel ?? 1);
  const ch = status.challenge;
  const measureOptions = measures.map((m) => ({ value: String(m.index), label: measureLabel(m) }));
  const hands = tracks.filter((t) => t.hand);
  const grandOnly = hands.length === 2 && tracks.length === 2;
  const handValue = grandOnly
    ? (() => {
        const r = s.userTracks.includes(hands.find((h) => h.hand === 'right')!.key);
        const l = s.userTracks.includes(hands.find((h) => h.hand === 'left')!.key);
        return r && l ? 'both' : r ? 'right' : l ? 'left' : 'none';
      })()
    : 'none';
  const setHands = (v: string) => {
    const right = hands.find((h) => h.hand === 'right')!.key;
    const left = hands.find((h) => h.hand === 'left')!.key;
    onChange({ userTracks: v === 'both' ? [right, left] : v === 'right' ? [right] : v === 'left' ? [left] : [] });
  };
  const toggleTrack = (key: string, on: boolean) => onChange({ userTracks: on ? [...new Set([...s.userTracks, key])] : s.userTracks.filter((k) => k !== key) });
  const stats = status.stats;
  const tempoValue = s.tempoOverride ?? Math.round(originalBpm);

  return (
    <div className="flex flex-col gap-3">
      <Panel title={tr('Practice mode')}>
        <Segmented<PracticeMode>
          label={tr('Practice mode')}
          value={s.mode}
          onChange={onMode}
          columns={3}
          size="sm"
          options={(Object.keys(MODE_INFO) as PracticeMode[]).map((m) => ({ value: m, label: MODE_INFO[m].label, title: MODE_INFO[m].help }))}
        />
        <p className="mt-2 text-xs text-muted">{MODE_INFO[s.mode].help}</p>
        {s.challenge && (
          <div className="mt-3 rounded-lg border border-blue/30 bg-blue-soft p-2.5 text-xs" aria-live="polite">
            <p className="flex items-center gap-1.5 font-semibold text-fg">
              <Target className="h-3.5 w-3.5 text-blue" />
              {!s.userTracks.length
                ? tr('Choose which part you play below.')
                : status.state === 'stopped' || status.state === 'paused'
                  ? ch.expected
                    ? tr('Last run: {accuracy}% — press Play for a new run', { accuracy: Math.round(ch.accuracy * 100) })
                    : tr('Press Play and play your part in time.')
                  : tr('Accuracy {value}%', { value: ch.expected ? Math.round(ch.accuracy * 100) : 0 })}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular text-muted">
              <span>{tr('Hits {hits}/{expected}', { hits: ch.hits, expected: ch.expected })}</span>
              <span>{tr('Missed {misses}', { misses: ch.misses })}</span>
              <span>{tr('Wrong/off-time {wrong}', { wrong: ch.wrong })}</span>
              {ch.hits > 0 && <span title={tr('Negative = early')}>{tr('{offset} ms avg', { offset: `${ch.meanOffsetMs >= 0 ? '+' : ''}${Math.round(ch.meanOffsetMs)}` })}</span>}
              <button type="button" onClick={onResetStats} className="ml-auto inline-flex items-center gap-1 font-sans font-semibold text-muted hover:text-fg">
                <RotateCcw className="h-3 w-3" /> {tr('Reset')}
              </button>
            </div>
          </div>
        )}
        {s.waitForNotes && (
          <div className="mt-3 rounded-lg border border-green/30 bg-green-soft p-2.5 text-xs">
            {status.waitingFor ? (
              <p className="font-semibold text-fg">
                {tr('Play:')}{' '}
                {status.waitingFor.map((m) => (
                  <span key={m} className={status.waitHits.includes(m) ? 'mr-1 font-mono text-green line-through' : 'mr-1 font-mono text-green'}>
                    {midiToName(m)}
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-muted">
                {!tracks.length || !s.userTracks.length
                  ? tr('Choose which part you play below.')
                  : status.state === 'stopped' || status.state === 'paused'
                    ? tr('Press Play — the music stops at each of your notes.')
                    : tr('Get ready for your next note…')}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular text-muted">
              <span>{tr('Prompts {prompts}', { prompts: stats.prompts })}</span>
              <span>{tr('Clean {cleanHits}', { cleanHits: stats.cleanHits })}</span>
              <span>{tr('Wrong notes {wrongNotes}', { wrongNotes: stats.wrongNotes })}</span>
              {stats.prompts > 0 && <span className="text-fg">{tr('{cleanHits}% first-try', { cleanHits: Math.round((stats.cleanHits / stats.prompts) * 100) })}</span>}
              <button type="button" onClick={onResetStats} className="ml-auto inline-flex items-center gap-1 font-sans font-semibold text-muted hover:text-fg">
                <RotateCcw className="h-3 w-3" /> {tr('Reset')}
              </button>
            </div>
          </div>
        )}
      </Panel>

      <Panel title={tr('Your part')}>
        {tracks.length === 0 ? (
          <p className="text-xs text-muted">{tr('No playable notes.')}</p>
        ) : grandOnly ? (
          <Segmented
            label={tr('Hands you play')}
            value={handValue}
            onChange={setHands}
            fullWidth
            size="sm"
            options={[
              { value: 'none', label: tr('Neither') },
              { value: 'right', label: tr('Right') },
              { value: 'left', label: tr('Left') },
              { value: 'both', label: tr('Both') },
            ]}
          />
        ) : (
          <div className="flex flex-col gap-2">
            {tracks.map((t) => (
              <Toggle key={t.key} label={tr('I play: {label}', { label: t.label })} description={tr('{noteCount} notes', { noteCount: t.noteCount })} checked={s.userTracks.includes(t.key)} onChange={(v) => toggleTrack(t.key, v)} />
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted">{tr('Parts you play are muted in the audio{value}', { value: s.waitForNotes ? tr(' and are what Wait mode listens for.') : s.challenge ? tr(' and are scored in real time by Challenge mode.') : tr('. Use Wait or Challenge mode to be checked.') })}</p>
      </Panel>

      <Panel title={tr('Tempo')}>
        <Slider label={tr('Speed')} min={25} max={125} step={5} value={Math.round(s.speed * 100)} onChange={(v) => onChange({ speed: v / 100 })} format={(v) => `${v}%`} />
        <div className="mt-2 flex items-end gap-2">
          <Slider className="flex-1" label={tr('Base tempo (♩/min)')} min={30} max={240} step={1} value={tempoValue} onChange={(v) => onChange({ tempoOverride: v === Math.round(originalBpm) ? null : v })} format={(v) => `${v}${s.tempoOverride ? '' : tr(' (score)')}`} />
          {s.tempoOverride !== null && (
            <Button size="sm" variant="ghost" onClick={() => onChange({ tempoOverride: null })}>
              {tr('Original')}
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">
          {trx('Playing at {effectiveBpm} bpm. Tempo changes written in the score scale along.', { effectiveBpm: <span className="font-mono tabular text-fg">{Math.round(effectiveBpm)}</span> })}
        </p>
      </Panel>

      <Panel title={tr('Loop A–B')}>
        <Toggle label={tr('Loop selected bars')} checked={s.loopOn} onChange={(v) => onChange({ loopOn: v })} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select label={tr('A (from)')} value={String(s.loop.from)} options={measureOptions} onChange={(v) => onChange({ loop: { from: Number(v), to: Math.max(Number(v), s.loop.to) } })} />
          <Select label={tr('B (to)')} value={String(s.loop.to)} options={measureOptions} onChange={(v) => onChange({ loop: { from: Math.min(Number(v), s.loop.from), to: Number(v) } })} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onChange({ loop: { from: currentMeasure, to: Math.max(currentMeasure, s.loop.to) } })}>
            {tr('A = current bar')}
          </Button>
          <Button size="sm" onClick={() => onChange({ loop: { from: Math.min(currentMeasure, s.loop.from), to: currentMeasure } })}>
            {tr('B = current bar')}
          </Button>
        </div>
      </Panel>

      <Panel title={tr('Count-in, click & view')}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{tr('Count-in')}</span>
            <Segmented<0 | 1 | 2>
              label={tr('Count-in bars')}
              size="sm"
              value={s.countIn}
              onChange={(v) => onChange({ countIn: v })}
              options={[
                { value: 0, label: tr('Off') },
                { value: 1, label: tr('1 bar') },
                { value: 2, label: tr('2 bars') },
              ]}
            />
          </div>
          <Toggle label={tr('Metronome click')} description={tr('Clicks on every beat, accent on the downbeat')} checked={s.metronome} onChange={(v) => onChange({ metronome: v })} />
          <Toggle label={tr('Follow (auto-scroll)')} description={tr('Keep the playing measure in view')} checked={s.follow} onChange={(v) => onChange({ follow: v })} />
        </div>
      </Panel>

      <Panel title={tr('Transpose & sound')}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{tr('Transpose')}</span>
          <Stepper label={tr('Transpose')} min={-12} max={12} value={s.transpose} onChange={(v) => onChange({ transpose: v })} format={(v) => (v > 0 ? `+${v}` : `${v}`)} />
        </div>
        <p className="mt-1.5 text-xs text-muted">
          {tr('Applies to the audio{value} only — the notation is not re-engraved{value2}.', { value: s.waitForNotes ? tr(' and to the notes Wait mode expects') : '', value2: s.transpose !== 0 ? tr(', so what you hear differs from the page') : '' })}
        </p>
        <Select className="mt-3" label={tr('Playback sound')} value={preset} options={SOUND_OPTIONS} onChange={(v) => onPreset(v)} />
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Badge tone={loadState === 'ready' ? 'green' : loadState === 'loading' ? 'amber' : loadState === 'fallback' ? 'amber' : 'red'}>
            {loadState === 'ready' ? tr('Ready') : loadState === 'loading' ? tr('Loading samples…') : loadState === 'fallback' ? tr('Using synth fallback') : tr('Sound unavailable')}
          </Badge>
          <span>{PRESET_META[preset].engine}</span>
        </div>
      </Panel>

      <Panel title={tr('Sight reading')} action={<Sparkles className="h-4 w-4 text-subtle" />}>
        <p className="text-xs text-muted">{tr('Generates a brand-new melody you have never seen, then opens it in Wait mode (or Challenge, if selected) so every note you play is checked.')}</p>
        <Select className="mt-2" label={tr('Difficulty')} value={String(level)} onChange={(v) => setLevel(Number(v) as SightLevel)} options={SIGHT_LEVELS.map((l) => ({ value: String(l.level), label: l.label }))} />
        <p className="mt-1 text-xs text-subtle">{SIGHT_LEVELS.find((l) => l.level === level)?.description}</p>
        <Button className="mt-2 w-full" variant={sightLevel ? 'primary' : 'secondary'} icon={<Sparkles className="h-4 w-4" />} onClick={() => onSightReading(level)}>
          {sightLevel ? tr('Next exercise') : tr('New sight-reading exercise')}
        </Button>
      </Panel>
    </div>
  );
}
