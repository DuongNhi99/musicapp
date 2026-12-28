import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, Heart, Play, ListPlus, AudioWaveform, Check } from 'lucide-react';
import { useInstrument } from '@/hooks/useInstrument';
import { useAudio } from '@/stores/audioStore';
import { useSettings } from '@/stores/settingsStore';
import { db } from '@/services/storage/db';
import { audioEngine } from '@/services/audio/AudioEngine';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Segmented, Select, TextInput } from '@/components/ui/controls';
import { Badge, PageHeader } from '@/components/ui/display';
import { EmptyState } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { ChordDiagram } from '@/components/music/ChordDiagram';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { buildChord, chordMidiNotes, chordPitchClasses, CHORD_TYPES, COMMON_SLASH_CHORDS, parseChordSymbol, type Chord, type ChordCategory } from '@/utils/music/chords';
import { getInterval } from '@/utils/music/intervals';
import { DEFAULT_ROOTS, pitchClass, pretty } from '@/utils/music/notes';
import { generateVoicings } from '@/utils/music/fretVoicings';
import { TUNING_BY_ID, tuningMidi } from '@/utils/music/tunings';
import { cn } from '@/utils/cn';
import { useScrollRow } from '@/hooks/useScrollRow';
import { tr } from '@/i18n';
import { searchKey } from '@/utils/format';

type InstrumentView = 'guitar' | 'piano' | 'ukulele';
const CATEGORIES: (ChordCategory | 'All' | 'Slash' | 'Favorites')[] = ['All', 'Triad', 'Seventh', 'Sixth', 'Suspended', 'Added', 'Extended', 'Power', 'Slash', 'Favorites'];

const GUITAR = TUNING_BY_ID['guitar-standard'];
const UKE = TUNING_BY_ID['ukulele-standard'];

export default function ChordLibraryPage() {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const preferFlats = useSettings((s) => s.preferFlats);
  const [query, setQuery] = useState('');
  const [root, setRoot] = useState('C');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [view, setView] = useState<InstrumentView>('guitar');
  const [selected, setSelected] = useState<string>('C');
  const favorites = useLiveQuery(() => db.savedChords.toArray(), []);
  const favSet = useMemo(() => new Set(favorites?.map((f) => f.symbol)), [favorites]);
  const { instrument: piano } = useInstrument('grand-piano');
  const { instrument: guitar } = useInstrument(view === 'ukulele' ? 'ukulele' : 'nylon-guitar');

  const chords: Chord[] = useMemo(() => {
    const q = query.trim();
    const parsed = q ? parseChordSymbol(q.replace(/^([a-g])/, (m) => m.toUpperCase())) : null;
    if (parsed) return [parsed];
    let list: Chord[] = [];
    if (category === 'Favorites') list = (favorites ?? []).map((f) => parseChordSymbol(f.symbol)).filter((c): c is Chord => !!c);
    else if (category === 'Slash') list = COMMON_SLASH_CHORDS.map((s) => buildChord(s.root, s.type, s.bass));
    else list = CHORD_TYPES.filter((t) => category === 'All' || t.category === category).map((t) => buildChord(root, t.id));
    if (q) {
      const ql = searchKey(q);
      list = (category === 'All' ? DEFAULT_ROOTS.flatMap((r) => CHORD_TYPES.map((t) => buildChord(r, t.id))) : list).filter(
        (c) => searchKey(c.type.name).includes(ql) || c.type.suffix.toLowerCase().includes(ql) || c.symbol.toLowerCase() === ql || c.type.aliases.some((a) => a.toLowerCase() === ql),
      );
      if (category === 'All') list = list.filter((c) => c.root === root || ql.length > 3).slice(0, 40);
    }
    return list;
  }, [query, root, category, favorites]);

  // keep the selection if it is in the visible list, otherwise show the first result (e.g. a typed symbol)
  const current = useMemo(() => (chords.some((c) => c.symbol === selected) ? parseChordSymbol(selected) : null) ?? chords[0] ?? parseChordSymbol(selected) ?? buildChord('C', 'maj'), [selected, chords]);
  const midi = chordMidiNotes(current, 3);
  const voicings = useMemo(() => {
    if (view === 'piano') return [];
    const t = view === 'ukulele' ? UKE : GUITAR;
    return generateVoicings({
      tuning: tuningMidi(t),
      chordPcs: chordPitchClasses(current),
      rootPc: pitchClass(current.root),
      bassPc: current.bass ? pitchClass(current.bass) : undefined,
      reentrant: view === 'ukulele',
      limit: 4,
    });
  }, [current, view]);

  const highlights = useMemo(() => {
    const m = new Map<number, KeyTone>();
    midi.forEach((n, i) => m.set(n, i === 0 || n % 12 === pitchClass(current.root) ? 'amber' : 'blue'));
    return m;
  }, [midi, current.root]);

  const playBlock = async () => {
    await ensureStarted();
    if (view === 'piano' || !voicings[0]) piano?.playChord(midi, 1.6, undefined, 0.7);
    else {
      const t = tuningMidi(view === 'ukulele' ? UKE : GUITAR);
      const notes = voicings[0].frets.map((f, i) => (f === null ? null : t[i] + f)).filter((x): x is number => x !== null);
      guitar?.playChord(notes, 2.2, undefined, 0.8, 0.014);
    }
  };
  const playArp = async () => {
    await ensureStarted();
    const inst = view === 'piano' ? piano : guitar;
    const notes = view === 'piano' || !voicings[0] ? midi : voicings[0].frets.map((f, i) => (f === null ? null : tuningMidi(view === 'ukulele' ? UKE : GUITAR)[i] + f)).filter((x): x is number => x !== null);
    // spread the arpeggio on the audio clock
    const now = audioEngine.soon(0.03);
    notes.forEach((n, i) => inst?.playNote(n, 1.2, now + i * 0.22, 0.72));
  };

  const toggleFavorite = async () => {
    if (favSet.has(current.symbol)) await db.savedChords.delete(current.symbol);
    else await db.savedChords.put({ symbol: current.symbol, createdAt: Date.now() });
  };

  const categoryRow = useScrollRow(category);
  const chordRow = useScrollRow<HTMLUListElement>(`${category}:${query}:${current.symbol}`);

  const addToPractice = async () => {
    const exists = await db.practiceItems.where('ref').equals(current.symbol).first();
    if (exists) {
      toast.info(tr('Already in your practice list'));
      return;
    }
    await db.practiceItems.add({ type: 'chord', ref: current.symbol, label: tr('Chord {symbol}', { symbol: current.symbol }), done: false, createdAt: Date.now() });
    toast.success(tr('Added to practice list'), tr('{symbol} — see it on your dashboard.', { symbol: pretty(current.symbol) }));
  };

  return (
    <div>
      <PageHeader title={tr('Chord Library')} subtitle={tr('Search any chord: notes, formula, sound and fingerings for guitar, piano and ukulele.')} />
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <TextInput label={tr('Search chords')} hideLabel value={query} onChange={setQuery} placeholder={tr('Try "F#m7", "C/E", "sus", "diminished"…')} icon={<Search className="h-4 w-4" />} />
        <Select label={tr('Root')} hideLabel value={root} onChange={setRoot} options={DEFAULT_ROOTS.map((r) => ({ value: r, label: tr('Root {r}', { r: pretty(r) }) }))} className="sm:w-36" />
        <Segmented label={tr('Instrument')} value={view} onChange={setView} options={[{ value: 'guitar', label: tr('Guitar') }, { value: 'piano', label: tr('Piano') }, { value: 'ukulele', label: tr('Ukulele') }]} />
      </div>
      <div ref={categoryRow} className="scroll-row -mx-4 mb-3 flex gap-1.5 px-4 sm:mx-0 sm:mb-4 sm:flex-wrap sm:px-0">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => setCategory(c)} className={cn('h-tap-sm shrink-0 rounded-lg border px-3 text-xs font-bold', category === c ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-surface text-muted hover:text-fg')} aria-pressed={category === c}>
            {c === 'Favorites' ? tr('♥ Favorites ({count})', { count: favorites?.length ?? 0 }) : tr(c)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* below lg the chords are a swipeable strip, so the chosen chord stays visible right under it */}
        <div className="min-w-0 lg:rounded-[var(--radius-card)] lg:border lg:border-line lg:bg-surface lg:shadow-card lg:max-h-[calc(100dvh-16rem)] lg:overflow-y-auto lg:p-2">
          {chords.length === 0 ? (
            <EmptyState title={category === 'Favorites' ? tr('No favorites yet') : tr('No chords match')} description={category === 'Favorites' ? tr('Tap the heart on any chord to save it here.') : tr('Try a chord symbol like Am7 or Gsus4.')} className="border-0" />
          ) : (
            <ul ref={chordRow} aria-label={tr('Chords')} className="scroll-row -mx-4 flex gap-2 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:block lg:px-0">
              {chords.map((c) => (
                <li key={c.symbol} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={current.symbol === c.symbol}
                    onClick={() => setSelected(c.symbol)}
                    className={cn('flex h-12 w-full min-w-14 items-center justify-center gap-2 rounded-xl border px-3 text-left lg:h-9 lg:justify-between lg:rounded-lg lg:border-transparent', current.symbol === c.symbol ? 'border-amber bg-amber-soft' : 'border-line bg-surface hover:bg-elevated lg:bg-transparent')}
                  >
                    <span className={cn('font-mono text-base font-bold lg:text-sm', current.symbol === c.symbol && 'text-amber')}>{pretty(c.symbol)}</span>
                    <span className="sr-only lg:hidden">{c.type.name}</span>
                    <span className="hidden truncate text-xs text-muted lg:block">
                      {c.type.name}
                      {c.bass && tr(' / {bass} bass', { bass: pretty(c.bass) })}
                    </span>
                    {favSet.has(c.symbol) && <Heart className="h-3.5 w-3.5 shrink-0 fill-red text-red" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-mono text-3xl font-bold text-amber">{pretty(current.symbol)}</h2>
                  <Badge>{tr(current.type.category)}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {pretty(current.root)} {current.type.name}
                  {current.bass && tr(' with {bass} in the bass', { bass: pretty(current.bass) })}
                </p>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={playBlock}>
                  {tr('Play')}
                </Button>
                <Button icon={<AudioWaveform className="h-4 w-4" />} onClick={playArp}>
                  {tr('Arpeggio')}
                </Button>
                <Button variant={favSet.has(current.symbol) ? 'danger' : 'secondary'} icon={<Heart className={cn('h-4 w-4', favSet.has(current.symbol) && 'fill-current')} />} onClick={toggleFavorite} aria-pressed={favSet.has(current.symbol)}>
                  {favSet.has(current.symbol) ? tr('Saved') : tr('Save')}
                </Button>
                <Button variant="secondary" icon={<ListPlus className="h-4 w-4" />} onClick={addToPractice}>
                  {tr('Practice')}
                </Button>
              </div>
            </div>
            <p className="mt-3 text-sm">{current.type.description}</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left align-bottom text-2xs uppercase text-subtle sm:tracking-wider">
                    <th className="pb-1 pr-2 font-bold">{tr('Note')}</th>
                    <th className="pb-1 pr-2 font-bold">{tr('Degree')}</th>
                    <th className="pb-1 pr-2 font-bold">{tr('Interval from root')}</th>
                    <th className="pb-1 pr-2 font-bold">{tr('Semitones')}</th>
                  </tr>
                </thead>
                <tbody>
                  {current.notes.map((n, i) => {
                    const iv = getInterval(current.type.intervals[i]);
                    return (
                      <tr key={n + i} className="border-t border-line">
                        <td className="py-1.5 font-mono font-bold">{pretty(n)}</td>
                        <td className="py-1.5 font-mono">{iv.degree}</td>
                        <td className="py-1.5 text-muted">{iv.name}</td>
                        <td className="py-1.5 font-mono text-muted">{iv.semitones}</td>
                      </tr>
                    );
                  })}
                  {current.bass && (
                    <tr className="border-t border-line">
                      <td className="py-1.5 font-mono font-bold">{pretty(current.bass)}</td>
                      <td className="py-1.5 font-mono">{tr('bass')}</td>
                      <td className="py-1.5 text-muted">{tr('Slash bass note')}</td>
                      <td className="py-1.5 font-mono text-muted">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <Panel title={view === 'piano' ? tr('Piano voicing') : tr('{instrument} shapes', { instrument: view === 'guitar' ? tr('Guitar') : tr('Ukulele') })}>
            {view === 'piano' ? (
              <>
                <PianoKeyboard
                  startMidi={36}
                  endMidi={72}
                  highlights={highlights}
                  labels="all"
                  preferFlats={preferFlats || /b/.test(current.symbol.slice(1, 2))}
                  showMinimap={false}
                  height={140}
                  minWhiteWidth={24}
                  onNoteOn={(m, v) => {
                    void ensureStarted();
                    piano?.noteOn(m, v);
                  }}
                  onNoteOff={(m) => piano?.noteOff(m)}
                  ariaLabel={tr('Piano showing {symbol}', { symbol: current.symbol })}
                />
                <p className="mt-2 text-xs text-muted">{tr('Root position{value}. Amber = root, blue = chord tones. Keys are playable.', { value: current.bass ? tr(' with the slash bass in the left hand') : '' })}</p>
              </>
            ) : voicings.length === 0 ? (
              <p className="text-sm text-muted">{tr('No comfortable shape found within four frets for this chord. Try the piano view.')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
                {voicings.map((v, i) => (
                  <div key={v.frets.join(',')} className="flex justify-center rounded-xl border border-line bg-elevated p-1 sm:p-2 [&>svg]:h-auto [&>svg]:max-w-full">
                    <ChordDiagram voicing={v} stringNames={(view === 'ukulele' ? UKE : GUITAR).notes.map((n) => n.replace(/\d/, ''))} title={i === 0 ? current.symbol : tr('Alt {i}', { i })} />
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <p className="flex items-center gap-1.5 text-xs text-subtle">
            <Check className="h-3.5 w-3.5 shrink-0" /> {tr('Fingerings are computed for standard tuning and limited to a 4-fret span; numbers show suggested fingers.')}
          </p>
        </div>
      </div>
    </div>
  );
}
