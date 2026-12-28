import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Headphones, Heart, History, ListMusic, Library, Search, SlidersHorizontal, Sparkles, Trash2, X, Play } from 'lucide-react';
import { PageHeader, SampleTag } from '@/components/ui/display';
import { Button, ButtonLink, IconButton } from '@/components/ui/Button';
import { Segmented, Select, Slider, TextInput, Toggle } from '@/components/ui/controls';
import { EmptyState, OfflineNotice } from '@/components/feedback/States';
import { useOnline } from '@/hooks/useMediaQuery';
import { useSettings } from '@/stores/settingsStore';
import { BPM_RANGE, DIFFICULTIES, GENRES, INSTRUMENTS, KEYS, MOODS, SKILL_LEVELS, TIME_SIGNATURES, TRACKS, getTrack, recommendTracks } from '@/data/backing-tracks/tracks';
import type { BackingTrack, TrackInstrument } from '@/services/backing-tracks/types';
import { formatRelative } from '@/utils/format';
import { useBackingTrackPlayer } from './useBackingTrackPlayer';
import { clearHistory, useFavorites, useRecentlyPlayed } from './useTrackLibrary';
import { ensureOfflineScan, useOfflineTracks } from './useOfflineTracks';
import { TrackCard } from './components/TrackCard';
import { TrackCover } from './components/TrackCover';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { PlaylistsPanel } from './components/PlaylistsPanel';
import { tr, trn } from '@/i18n';
import { trx } from '@/i18n/rich';
import { searchKey } from '@/utils/format';
import { formatKey } from '@/services/backing-tracks/timing';

type Tab = 'library' | 'favorites' | 'recent' | 'playlists';
type SortKey = 'title' | 'bpm-asc' | 'bpm-desc' | 'duration' | 'difficulty' | 'recent';
type DurationBucket = 'all' | 'short' | 'medium' | 'long';

interface Filters {
  genre: string;
  difficulty: string;
  key: string;
  time: string;
  instrument: string;
  mood: string;
  skill: string;
  duration: DurationBucket;
  bpmMin: number;
  bpmMax: number;
  stems: 'all' | 'stems' | 'mix';
  offlineOnly: boolean;
}

const DEFAULT_FILTERS: Filters = {
  genre: 'all',
  difficulty: 'all',
  key: 'all',
  time: 'all',
  instrument: 'all',
  mood: 'all',
  skill: 'all',
  duration: 'all',
  bpmMin: BPM_RANGE[0],
  bpmMax: BPM_RANGE[1],
  stems: 'all',
  offlineOnly: false,
};

const DIFF_RANK = { Easy: 0, Medium: 1, Hard: 2 } as const;
const all = (label: string) => ({ value: 'all', label });

function durationBucket(sec: number): DurationBucket {
  return sec < 32 ? 'short' : sec <= 40 ? 'medium' : 'long';
}

function activeFilterCount(f: Filters) {
  let n = 0;
  for (const k of ['genre', 'difficulty', 'key', 'time', 'instrument', 'mood', 'skill', 'duration', 'stems'] as const) if (f[k] !== 'all') n++;
  if (f.bpmMin !== BPM_RANGE[0] || f.bpmMax !== BPM_RANGE[1]) n++;
  if (f.offlineOnly) n++;
  return n;
}

export default function BackingTracksPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'library';
  const setTab = (t: Tab) => setParams(t === 'library' ? {} : { tab: t }, { replace: true });
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<SortKey>('title');
  const [playlistTarget, setPlaylistTarget] = useState<BackingTrack | null>(null);
  const online = useOnline();
  const { favorites } = useFavorites();
  const { recent } = useRecentlyPlayed(24);
  const offline = useOfflineTracks((s) => s.entries);
  const focus = useSettings((s) => s.focusInstrument);
  const skill = useSettings((s) => s.skillLevel);
  const playQueue = useBackingTrackPlayer((s) => s.playQueue);

  useEffect(() => ensureOfflineScan(), []);

  const recentRank = useMemo(() => new Map(recent.map((r, i) => [r.trackId, i])), [recent]);
  const recommended = useMemo(() => recommendTracks(focus, skill, 4), [focus, skill]);
  const nFilters = activeFilterCount(filters);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const results = useMemo(() => {
    const q = searchKey(query.trim());
    let list = TRACKS.filter((t) => {
      if (tab === 'favorites' && !favorites.has(t.id)) return false;
      if (q) {
        const hay = searchKey([t.title, t.genre, t.mood, t.key, `${t.key} ${t.mode}`, formatKey(t), t.feel, ...t.tags, ...t.chords.map((c) => c.symbol), t.description].join(' '));
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      const f = filters;
      if (f.genre !== 'all' && t.genre !== f.genre) return false;
      if (f.difficulty !== 'all' && t.difficulty !== f.difficulty) return false;
      if (f.key !== 'all' && `${t.key} ${t.mode}` !== f.key) return false;
      if (f.time !== 'all' && `${t.timeSignature[0]}/${t.timeSignature[1]}` !== f.time) return false;
      if (f.instrument !== 'all' && !t.instrumentFocus.includes(f.instrument as TrackInstrument)) return false;
      if (f.mood !== 'all' && t.mood !== f.mood) return false;
      if (f.skill !== 'all' && t.skillLevel !== f.skill) return false;
      if (f.duration !== 'all' && durationBucket(t.durationSec) !== f.duration) return false;
      if (t.bpm < f.bpmMin || t.bpm > f.bpmMax) return false;
      if (f.stems === 'stems' && !t.stems.length) return false;
      if (f.stems === 'mix' && t.stems.length) return false;
      if (f.offlineOnly && offline[t.id]?.status !== 'saved') return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'bpm-asc':
          return a.bpm - b.bpm;
        case 'bpm-desc':
          return b.bpm - a.bpm;
        case 'duration':
          return a.durationSec - b.durationSec;
        case 'difficulty':
          return DIFF_RANK[a.difficulty] - DIFF_RANK[b.difficulty] || a.title.localeCompare(b.title);
        case 'recent':
          return (recentRank.get(a.id) ?? 1e9) - (recentRank.get(b.id) ?? 1e9) || a.title.localeCompare(b.title);
        default:
          return a.title.localeCompare(b.title);
      }
    });
    return list;
  }, [query, filters, sort, tab, favorites, offline, recentRank]);

  const showGrid = tab === 'library' || tab === 'favorites';

  return (
    <div>
      <PageHeader
        icon={<Headphones className="h-5 w-5" />}
        title={tr('Backing Tracks')}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {tr('{count} original loopable jam tracks with exact BPM, key and chords', { count: TRACKS.length })} <SampleTag>{tr('Original demo library')}</SampleTag>
          </span>
        }
        actions={
          <ButtonLink to="/jam-studio" variant="secondary" icon={<Sparkles className="h-4 w-4" />}>
            {tr('Jam Studio')}
          </ButtonLink>
        }
      />

      {!online && <OfflineNotice>{tr("You're offline — only tracks you've saved offline can play. Saved tracks show a green “Offline” badge.")}</OfflineNotice>}

      <div className="mb-4 mt-3 flex flex-wrap items-center gap-2">
        <Segmented<Tab>
          label={tr('Library section')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'library', label: <span className="inline-flex items-center gap-1.5"><Library className="hidden h-4 w-4 sm:block" />{tr('Library')}</span> },
            { value: 'favorites', label: <span className="inline-flex items-center gap-1.5"><Heart className="hidden h-4 w-4 sm:block" />{tr('Favorites{value}', { value: favorites.size ? ` (${favorites.size})` : '' })}</span> },
            { value: 'recent', label: <span className="inline-flex items-center gap-1.5"><History className="hidden h-4 w-4 sm:block" />{tr('Recent')}</span> },
            { value: 'playlists', label: <span className="inline-flex items-center gap-1.5"><ListMusic className="hidden h-4 w-4 sm:block" />{tr('Playlists')}</span> },
          ]}
        />
      </div>

      {tab === 'library' && !query && nFilters === 0 && (
        <section className="mb-6" aria-labelledby="rec-h">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
            <h2 id="rec-h" className="text-sm font-bold uppercase tracking-wider text-subtle">
              {tr('Recommended for you')}
            </h2>
            <Link to="/settings" className="py-1 text-xs text-muted hover:text-fg">
              {tr('Based on your focus instrument ({focus}) & level ({skill})', { focus, skill: tr(skill) })}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {recommended.map(({ track, reason }) => (
              <RecommendedRow key={track.id} track={track} reason={reason} />
            ))}
          </div>
        </section>
      )}

      {showGrid && (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <TextInput label={tr('Search tracks')} hideLabel value={query} onChange={setQuery} placeholder={tr('Search title, genre, key, chord, tag…')} icon={<Search className="h-4 w-4" />} className="min-w-full flex-1 sm:min-w-[220px]" />
            <Button variant={showFilters || nFilters ? 'blue' : 'secondary'} icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              {tr('Filters{value}', { value: nFilters ? ` (${nFilters})` : '' })}
            </Button>
            <Select<SortKey>
              label={tr('Sort by')}
              hideLabel
              value={sort}
              onChange={setSort}
              className="min-w-0 flex-1 sm:w-44 sm:flex-none"
              options={[
                { value: 'title', label: tr('Sort: Title A–Z') },
                { value: 'bpm-asc', label: tr('Sort: BPM (slow → fast)') },
                { value: 'bpm-desc', label: tr('Sort: BPM (fast → slow)') },
                { value: 'duration', label: tr('Sort: Duration') },
                { value: 'difficulty', label: tr('Sort: Difficulty') },
                { value: 'recent', label: tr('Sort: Recently played') },
              ]}
            />
          </div>

          {showFilters && (
            <section className="card mb-4 p-3 sm:p-4" aria-label={tr('Filters')}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <Select label={tr('Genre')} value={filters.genre} onChange={(v) => set('genre', v)} options={[all(tr('All genres')), ...GENRES.map((g) => ({ value: g, label: g }))]} />
                <Select label={tr('Difficulty')} value={filters.difficulty} onChange={(v) => set('difficulty', v)} options={[all(tr('Any')), ...DIFFICULTIES.map((d) => ({ value: d, label: tr(d) }))]} />
                <Select label={tr('Key')} value={filters.key} onChange={(v) => set('key', v)} options={[all(tr('Any key')), ...KEYS.map((k) => ({ value: k, label: formatKey({ key: k.split(' ')[0], mode: k.endsWith('minor') ? 'minor' : 'major' }) }))]} />
                <Select label={tr('Time signature')} value={filters.time} onChange={(v) => set('time', v)} options={[all(tr('Any')), ...TIME_SIGNATURES.map((t) => ({ value: t, label: t }))]} />
                <Select label={tr('Instrument focus')} value={filters.instrument} onChange={(v) => set('instrument', v)} options={[all(tr('Any instrument')), ...INSTRUMENTS.map((i) => ({ value: i.id, label: i.label }))]} />
                <Select label={tr('Mood')} value={filters.mood} onChange={(v) => set('mood', v)} options={[all(tr('Any mood')), ...MOODS.map((m) => ({ value: m, label: m }))]} />
                <Select label={tr('Skill level')} value={filters.skill} onChange={(v) => set('skill', v)} options={[all(tr('Any level')), ...SKILL_LEVELS.map((s) => ({ value: s, label: tr(s) }))]} />
                <Select<DurationBucket>
                  label={tr('Duration')}
                  value={filters.duration}
                  onChange={(v) => set('duration', v)}
                  options={[
                    { value: 'all', label: tr('Any length') },
                    { value: 'short', label: tr('Under 32 s') },
                    { value: 'medium', label: '32–40 s' },
                    { value: 'long', label: tr('Over 40 s') },
                  ]}
                />
                <Select<Filters['stems']>
                  label={tr('Stems')}
                  value={filters.stems}
                  onChange={(v) => set('stems', v)}
                  options={[
                    { value: 'all', label: tr('Any') },
                    { value: 'stems', label: tr('With isolated stems') },
                    { value: 'mix', label: tr('Full mix only') },
                  ]}
                />
                <div className="flex items-end pb-2">
                  <Toggle label={tr('Saved offline')} checked={filters.offlineOnly} onChange={(v) => set('offlineOnly', v)} className="w-full" />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Slider label={tr('Min BPM')} min={BPM_RANGE[0]} max={BPM_RANGE[1]} value={filters.bpmMin} onChange={(v) => set('bpmMin', Math.min(v, filters.bpmMax))} />
                <Slider label={tr('Max BPM')} min={BPM_RANGE[0]} max={BPM_RANGE[1]} value={filters.bpmMax} onChange={(v) => set('bpmMax', Math.max(v, filters.bpmMin))} />
              </div>
              {nFilters > 0 && (
                <div className="mt-3 flex justify-end">
                  <Button size="sm" variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => setFilters(DEFAULT_FILTERS)}>
                    {tr('Clear filters')}
                  </Button>
                </div>
              )}
            </section>
          )}

          <div className="mb-3 flex items-center justify-between gap-2 text-sm text-muted">
            <span aria-live="polite">
              {trn('{n} track', '{n} tracks', results.length)}
            </span>
            {results.length > 1 && (
              <Button size="sm" variant="ghost" icon={<Play className="h-4 w-4" />} onClick={() => void playQueue(results.map((t) => t.id))}>
                {tr('Play all as queue')}
              </Button>
            )}
          </div>

          {results.length === 0 ? (
            tab === 'favorites' && favorites.size === 0 ? (
              <EmptyState icon={<Heart className="h-6 w-6" />} title={tr('No favorites yet')} description={tr('Tap the heart on any track to keep it here.')} action={<Button onClick={() => setTab('library')}>{tr('Browse library')}</Button>} />
            ) : (
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title={tr('No tracks match')}
                description={tr('Try a different search or clear some filters.')}
                action={
                  <Button
                    onClick={() => {
                      setQuery('');
                      setFilters(DEFAULT_FILTERS);
                    }}
                  >
                    {tr('Clear search & filters')}
                  </Button>
                }
              />
            )
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {results.map((t) => (
                <TrackCard key={t.id} track={t} favorite={favorites.has(t.id)} onAddToPlaylist={setPlaylistTarget} queue={results.map((r) => r.id)} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'recent' && (
        <section>
          {recent.length === 0 ? (
            <EmptyState icon={<History className="h-6 w-6" />} title={tr('Nothing played yet')} description={tr('Tracks you play show up here.')} />
          ) : (
            <>
              <div className="mb-2 flex justify-end">
                <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => void clearHistory()}>
                  {tr('Clear history')}
                </Button>
              </div>
              <ul className="card divide-y divide-line">
                {recent.map((r) => {
                  const t = getTrack(r.trackId)!;
                  return (
                    <li key={r.trackId} className="flex items-center gap-3 p-2.5 sm:p-3">
                      <TrackCover track={t} className="h-12 w-12" rounded="rounded-lg" label={false} />
                      <Link to={`/backing-tracks/${t.id}`} className="min-w-0 flex-1">
                        <span className="block truncate font-semibold hover:text-amber">{t.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {trx('{genre} · {bpm} · played {time}', { genre: t.genre, bpm: <span className="font-mono">{t.bpm} BPM</span>, time: formatRelative(r.playedAt) })}
                        </span>
                      </Link>
                      <IconButton label={tr('Play {title}', { title: t.title })} variant="secondary" onClick={() => void playQueue(recent.map((x) => x.trackId), recent.indexOf(r))}>
                        <Play className="h-4 w-4" />
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === 'playlists' && <PlaylistsPanel />}

      <AddToPlaylistModal track={playlistTarget} open={!!playlistTarget} onClose={() => setPlaylistTarget(null)} />
    </div>
  );
}

function RecommendedRow({ track, reason }: { track: BackingTrack; reason: string }) {
  const open = useBackingTrackPlayer((s) => s.open);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
      <TrackCover track={track} className="h-14 w-14" rounded="rounded-lg" label={false} />
      <Link to={`/backing-tracks/${track.id}`} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold hover:text-amber">{track.title}</span>
        <span className="block truncate text-xs text-muted">
          {track.genre} · <span className="font-mono">{track.bpm} BPM</span>
        </span>
        <span className="mt-0.5 block truncate text-2xs font-semibold text-amber">{reason}</span>
      </Link>
      <IconButton label={tr('Play {title}', { title: track.title })} variant="primary" onClick={() => void open(track.id, { autoplay: true })}>
        <Play className="h-4 w-4" />
      </IconButton>
    </div>
  );
}
