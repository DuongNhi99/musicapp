import { useMemo, useState } from 'react';
import { Download, ListMusic, ListPlus, Play, Save, Shuffle, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Segmented, Select, Slider, TextInput, Toggle } from '@/components/ui/controls';
import { Badge, PageHeader } from '@/components/ui/display';
import { toast } from '@/components/feedback/toast';
import { db } from '@/services/storage/db';
import { downloadMidi, progressionToMidi } from '@/services/midi/progressionExport';
import { PRESET_META, type InstrumentPresetId } from '@/services/audio/instruments/presets';
import { MAJOR_KEYS, MINOR_KEYS, type Mode } from '@/utils/music/keys';
import { pitchClass, pretty } from '@/utils/music/notes';
import { BAR_OPTIONS, generateProgression, progressionFromSymbols, randomSeed, supportedBars, type Progression } from './generate';
import { GENRES, GENRE_LABEL, type Genre } from './templates';
import { bassMidi, guitarMidi, keyboardMidi } from './playbackPlan';
import { compStyleFor, useProgressionPlayer } from './useProgressionPlayer';
import { ChordStrip } from './ChordStrip';
import { VoicingsPanel } from './VoicingsPanel';
import { SavedProgressions, type SavedProgressionRow } from './SavedProgressions';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';
import { keyName } from '@/utils/music/keys';

const PRESETS: InstrumentPresetId[] = ['acoustic-guitar', 'grand-piano', 'electric-piano', 'organ', 'strings'];
/** General MIDI programs for export */
const GM_PROGRAM: Partial<Record<InstrumentPresetId, number>> = { 'grand-piano': 0, 'electric-piano': 4, organ: 16, strings: 48, 'acoustic-guitar': 25 };
const DEFAULT_BPM: Record<Genre, number> = { pop: 100, emotional: 74, rock: 118, jazz: 132, blues: 92, lofi: 78 };

interface GenSettings {
  key: string;
  mode: Mode;
  genre: Genre;
  bars: number;
  quickChange: boolean;
  seed: number;
}

/** Map a key to the picker list of the other mode, keeping the same tonic pitch (Db major → C# minor). */
function keyForMode(key: string, mode: Mode): string {
  const list = mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  if (list.includes(key)) return key;
  const pc = pitchClass(key);
  return list.find((k) => pitchClass(k) === pc) ?? list[0];
}

const keyLabel = (key: string, mode: Mode) => keyName(pretty(key), mode);

export default function ProgressionsPage() {
  const [gen, setGen] = useState<GenSettings>({ key: 'C', mode: 'major', genre: 'pop', bars: 4, quickChange: false, seed: randomSeed() });
  const [loaded, setLoaded] = useState<{ name: string; progression: Progression } | null>(null);
  const [bpm, setBpm] = useState(DEFAULT_BPM.pop);
  const [preset, setPreset] = useState<InstrumentPresetId>('acoustic-guitar');
  const [drums, setDrums] = useState(true);
  const [click, setClick] = useState(false);
  const [bass, setBass] = useState(true);
  const [name, setName] = useState('');

  const generated = useMemo(() => generateProgression(gen), [gen]);
  const progression = loaded?.progression ?? generated;
  const player = useProgressionPlayer({ progression, bpm, preset, drums, click, bass });

  const update = (patch: Partial<GenSettings>) => {
    setLoaded(null);
    setGen((g) => ({ ...g, ...patch }));
  };

  const setGenre = (genre: Genre) => {
    const allowed = supportedBars(genre);
    update({ genre, bars: allowed.includes(gen.bars) ? gen.bars : 12 });
    setBpm(DEFAULT_BPM[genre]);
  };

  const chordsLine = progression.chords.map((c) => c.symbol);
  const defaultName = `${keyLabel(progression.key, progression.mode)} · ${GENRE_LABEL[progression.genre]}`;

  const save = async () => {
    const row: SavedProgressionRow = {
      name: name.trim() || defaultName,
      key: progression.key,
      mode: progression.mode,
      bpm,
      chords: chordsLine,
      romans: progression.chords.map((c) => c.roman),
      genre: progression.genre,
      createdAt: Date.now(),
      beats: progression.chords.map((c) => c.beats),
    };
    await db.savedProgressions.add(row);
    setName('');
    toast.success(tr('Progression saved'), row.name);
  };

  const addToPractice = async () => {
    const ref = JSON.stringify({ key: progression.key, mode: progression.mode, genre: progression.genre, bpm, chords: chordsLine, romans: progression.chords.map((c) => c.roman), beats: progression.chords.map((c) => c.beats) });
    await db.practiceItems.add({ type: 'progression', ref, label: `${defaultName}: ${chordsLine.slice(0, 4).map(pretty).join(' – ')}${chordsLine.length > 4 ? ' …' : ''}`, done: false, createdAt: Date.now() });
    toast.success(tr('Added to your practice list'));
  };

  const exportMidi = () => {
    const guitar = compStyleFor(preset) === 'guitar';
    const bytes = progressionToMidi({
      bpm,
      name: defaultName,
      includeBass: bass,
      chordProgram: GM_PROGRAM[preset] ?? 0,
      chords: progression.chords.map((c) => ({ notes: (guitar ? guitarMidi(c.chord) : null) ?? keyboardMidi(c.chord), bass: bassMidi(c.chord), beats: c.beats, symbol: c.symbol })),
    });
    const file = `${progression.key.replace('#', 's')}-${progression.mode}-${progression.genre}.mid`;
    downloadMidi(bytes, file);
    toast.success(tr('MIDI exported'), `${file} — ${bass ? tr('chords + bass tracks') : tr('chord track')}`);
  };

  const load = (row: SavedProgressionRow) => {
    const p = progressionFromSymbols(row);
    if (!p.chords.length) {
      toast.error(tr('Could not load progression'), tr('Its chord symbols were not recognised.'));
      return;
    }
    setLoaded({ name: row.name, progression: p });
    setGen((g) => ({ ...g, key: row.key, mode: row.mode, genre: p.genre, bars: supportedBars(p.genre).includes(p.bars) ? p.bars : g.bars }));
    setBpm(row.bpm);
    toast.info(tr('Loaded'), row.name);
  };

  const keys = gen.mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  const allowedBars = supportedBars(gen.genre);
  const genreInfo = GENRES.find((g) => g.id === gen.genre);

  return (
    <div className="space-y-4">
      <PageHeader title={tr('Progression Generator')} subtitle={tr('Theory-correct chord progressions by genre — play them, save them, export MIDI.')} icon={<ListMusic className="h-5 w-5" />} />

      <Card className="space-y-4 p-3 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label={tr('Key')} value={gen.key} onChange={(key) => update({ key })} options={keys.map((k) => ({ value: k, label: keyLabel(k, gen.mode) }))} />
          <div className="min-w-0">
            <span className="mb-1 block text-xs font-semibold text-muted">{tr('Mode')}</span>
            <Segmented
              label={tr('Mode')}
              fullWidth
              value={gen.mode}
              onChange={(mode) => update({ mode, key: keyForMode(gen.key, mode) })}
              options={[
                { value: 'major', label: tr('Major') },
                { value: 'minor', label: tr('Minor') },
              ]}
            />
          </div>
          <Select
            label={tr('Bars')}
            value={String(gen.bars)}
            onChange={(v) => update({ bars: Number(v) })}
            options={BAR_OPTIONS.map((b) => ({ value: String(b), label: tr('{bars} bars{note}', { bars: b, note: allowedBars.includes(b) ? '' : tr(' (n/a for blues)') }), disabled: !allowedBars.includes(b) }))}
          />
          <Select label={tr('Instrument')} value={preset} onChange={setPreset} options={PRESETS.map((p) => ({ value: p, label: PRESET_META[p].name + (p === 'acoustic-guitar' ? tr(' (strum)') : '') }))} />
        </div>

        <div className="min-w-0">
          <span className="mb-1 block text-xs font-semibold text-muted">{tr('Genre / mood')}</span>
          <Segmented label={tr('Genre')} value={gen.genre} onChange={setGenre} options={GENRES.map((g) => ({ value: g.id, label: g.label }))} />
          <p className="mt-1 text-xs text-muted">
            {genreInfo?.blurb}
            {gen.genre === 'blues' && tr(' Blues comes in 8, 12 and 16-bar forms, so a 4-bar loop is not offered.')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Slider label={tr('Tempo')} value={bpm} min={50} max={200} onChange={setBpm} format={(v) => `${v} BPM`} />
          <Toggle label={tr('Drums')} description={tr('Genre groove')} checked={drums} onChange={setDrums} />
          <Toggle label={tr('Bass line')} description={tr('Also exported to MIDI')} checked={bass} onChange={setBass} />
          <Toggle label={tr('Click')} description={tr('Metronome on every beat')} checked={click} onChange={setClick} />
          {gen.genre === 'blues' && gen.bars !== 8 && <Toggle label={tr('Quick change')} description={tr('IV7 in bar 2')} checked={gen.quickChange} onChange={(quickChange) => update({ quickChange })} />}
        </div>

        <div className="flex flex-wrap gap-2">
          {player.playing ? (
            <Button variant="primary" icon={<Square className="h-4 w-4" />} onClick={player.stop}>
              {tr('Stop')}
            </Button>
          ) : (
            <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={() => void player.play()}>
              {tr('Play loop')}
            </Button>
          )}
          <Button icon={<Shuffle className="h-4 w-4" />} onClick={() => update({ seed: randomSeed() })}>
            {tr('Regenerate')}
          </Button>
          <Button icon={<ListPlus className="h-4 w-4" />} onClick={() => void addToPractice()}>
            {tr('Add to practice')}
          </Button>
          <Button icon={<Download className="h-4 w-4" />} onClick={exportMidi}>
            {tr('Export MIDI')}
          </Button>
        </div>
        {player.playing && <p className="text-xs text-subtle">{tr('Chord, tempo and instrument changes take effect from the next bar line (the loop restarts from bar 1).')}</p>}
      </Card>

      <Card className="space-y-3 p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold">{loaded ? loaded.name : keyLabel(progression.key, progression.mode)}</h2>
          <Badge tone="amber">{GENRE_LABEL[progression.genre]}</Badge>
          <Badge>
            {trx('{bars} bars', { bars: <span className="font-mono tabular">{progression.bars}</span> })}
          </Badge>
          {player.loadState === 'loading' && <Badge tone="blue">{tr('Loading piano samples…')}</Badge>}
        </div>
        <p className="text-xs text-muted">
          {tr('{value} Tap a chord to hear it.', { value: loaded ? tr('Loaded from your saved progressions.') : tr('Built from: {sources}.', { sources: progression.sources.join(' + ') }) })}
        </p>
        <ChordStrip progression={progression} activeIndex={player.activeIndex} onAudition={(i) => void player.audition(i)} />
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <TextInput label={tr('Name')} value={name} onChange={setName} placeholder={defaultName} className="min-w-0 flex-1 sm:max-w-xs" />
          <Button icon={<Save className="h-4 w-4" />} onClick={() => void save()}>
            {tr('Save')}
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <VoicingsPanel chords={progression.chords} onAudition={(i) => void player.audition(i)} />
        <SavedProgressions onLoad={load} />
      </div>
    </div>
  );
}
