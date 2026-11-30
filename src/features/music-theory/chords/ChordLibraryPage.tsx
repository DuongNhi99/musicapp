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
  const { instrument: guitar } = useInstrument(view === 'ukulele' ? 'ukulele' : 'acoustic-guitar');

  const chords: Chord[] = useMemo(() => {
    const q = query.trim();
    const parsed = q ? parseChordSymbol(q.replace(/^([a-g])/, (m) => m.toUpperCase())) : null;
    if (parsed) return [parsed];
    let list: Chord[] = [];
    if (category === 'Favorites') list = (favorites ?? []).map((f) => parseChordSymbol(f.symbol)).filter((c): c is Chord => !!c);
    else if (category === 'Slash') list = COMMON_SLASH_CHORDS.map((s) => buildChord(s.root, s.type, s.bass));
    else list = CHORD_TYPES.filter((t) => category === 'All' || t.category === category).map((t) => buildChord(root, t.id));
    if (q) {
      const ql = q.toLowerCase();
      list = (category === 'All' ? DEFAULT_ROOTS.flatMap((r) => CHORD_TYPES.map((t) => buildChord(r, t.id))) : list).filter(
        (c) => c.type.name.toLowerCase().includes(ql) || c.symbol.toLowerCase() === ql || c.type.aliases.some((a) => a.toLowerCase() === ql),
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

  const addToPractice = async () => {
    const exists = await db.practiceItems.where('ref').equals(current.symbol).first();
    if (exists) {
      toast.info('Already in your practice list');
      return;
    }
    await db.practiceItems.add({ type: 'chord', ref: current.symbol, label: `Chord ${current.symbol}`, done: false, createdAt: Date.now() });
    toast.success('Added to practice list', `${pretty(current.symbol)} — see it on your dashboard.`);
  };

  return (
    <div>
      <PageHeader title="Chord Library" subtitle="Search any chord: notes, formula, sound and fingerings for guitar, piano and ukulele." />
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <TextInput label="Search chords" hideLabel value={query} onChange={setQuery} placeholder='Try "F#m7", "C/E", "sus", "diminished"…' icon={<Search className="h-4 w-4" />} />
        <Select label="Root" hideLabel value={root} onChange={setRoot} options={DEFAULT_ROOTS.map((r) => ({ value: r, label: `Root ${pretty(r)}` }))} className="sm:w-36" />
        <Segmented label="Instrument" value={view} onChange={setView} options={[{ value: 'guitar', label: 'Guitar' }, { value: 'piano', label: 'Piano' }, { value: 'ukulele', label: 'Ukulele' }]} />
      </div>
      <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => setCategory(c)} className={cn('h-8 shrink-0 rounded-lg border px-3 text-xs font-bold', category === c ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-surface text-muted hover:text-fg')} aria-pressed={category === c}>
            {c === 'Favorites' ? `♥ Favorites (${favorites?.length ?? 0})` : c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="card max-h-[60vh] overflow-y-auto p-2 lg:max-h-[calc(100dvh-16rem)]">
          {chords.length === 0 ? (
            <EmptyState title={category === 'Favorites' ? 'No favorites yet' : 'No chords match'} description={category === 'Favorites' ? 'Tap the heart on any chord to save it here.' : 'Try a chord symbol like Am7 or Gsus4.'} className="border-0" />
          ) : (
            <ul role="listbox" aria-label="Chords">
              {chords.map((c) => (
                <li key={c.symbol}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={current.symbol === c.symbol}
                    onClick={() => setSelected(c.symbol)}
                    className={cn('flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left', current.symbol === c.symbol ? 'bg-amber-soft' : 'hover:bg-elevated')}
                  >
                    <span className={cn('font-mono text-sm font-bold', current.symbol === c.symbol && 'text-amber')}>{pretty(c.symbol)}</span>
                    <span className="truncate text-xs text-muted">
                      {c.type.name}
                      {c.bass && ` / ${pretty(c.bass)} bass`}
                    </span>
                    {favSet.has(c.symbol) && <Heart className="h-3.5 w-3.5 shrink-0 fill-red text-red" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-mono text-3xl font-bold text-amber">{pretty(current.symbol)}</h2>
                  <Badge>{current.type.category}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {pretty(current.root)} {current.type.name}
                  {current.bass && ` with ${pretty(current.bass)} in the bass`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={playBlock}>
                  Play
                </Button>
                <Button icon={<AudioWaveform className="h-4 w-4" />} onClick={playArp}>
                  Arpeggio
                </Button>
                <Button variant={favSet.has(current.symbol) ? 'danger' : 'secondary'} icon={<Heart className={cn('h-4 w-4', favSet.has(current.symbol) && 'fill-current')} />} onClick={toggleFavorite} aria-pressed={favSet.has(current.symbol)}>
                  {favSet.has(current.symbol) ? 'Saved' : 'Save'}
                </Button>
                <Button variant="ghost" icon={<ListPlus className="h-4 w-4" />} onClick={addToPractice}>
                  Practice
                </Button>
              </div>
            </div>
            <p className="mt-3 text-sm">{current.type.description}</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[360px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-subtle">
                    <th className="pb-1 font-bold">Note</th>
                    <th className="pb-1 font-bold">Degree</th>
                    <th className="pb-1 font-bold">Interval from root</th>
                    <th className="pb-1 font-bold">Semitones</th>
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
                      <td className="py-1.5 font-mono">bass</td>
                      <td className="py-1.5 text-muted">Slash bass note</td>
                      <td className="py-1.5 font-mono text-muted">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <Panel title={view === 'piano' ? 'Piano voicing' : `${view === 'guitar' ? 'Guitar' : 'Ukulele'} shapes`}>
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
                  ariaLabel={`Piano showing ${current.symbol}`}
                />
                <p className="mt-2 text-xs text-muted">Root position{current.bass ? ' with the slash bass in the left hand' : ''}. Amber = root, blue = chord tones. Keys are playable.</p>
              </>
            ) : voicings.length === 0 ? (
              <p className="text-sm text-muted">No comfortable shape found within four frets for this chord. Try the piano view.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {voicings.map((v, i) => (
                  <div key={v.frets.join(',')} className="rounded-xl border border-line bg-elevated p-2">
                    <ChordDiagram voicing={v} stringNames={(view === 'ukulele' ? UKE : GUITAR).notes.map((n) => n.replace(/\d/, ''))} title={i === 0 ? current.symbol : `Alt ${i}`} />
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <p className="flex items-center gap-1.5 text-xs text-subtle">
            <Check className="h-3.5 w-3.5" /> Fingerings are computed for standard tuning and limited to a 4-fret span; numbers show suggested fingers.
          </p>
        </div>
      </div>
    </div>
  );
}
