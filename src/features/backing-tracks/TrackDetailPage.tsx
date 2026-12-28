import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, ListPlus, Pause, Play, Sparkles, Layers, Info, Scale } from 'lucide-react';
import { Badge, SampleTag } from '@/components/ui/display';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/feedback/States';
import { getTrack, INSTRUMENTS } from '@/data/backing-tracks/tracks';
import { formatKey, formatTime, formatTimeSignature, prettyNote } from '@/services/backing-tracks/timing';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer } from './useBackingTrackPlayer';
import { toggleFavorite, useFavorites } from './useTrackLibrary';
import { TrackCover } from './components/TrackCover';
import { StemsBadge } from './components/TrackCard';
import { OfflineButton } from './components/OfflineControls';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { ChordChart } from './components/ChordChart';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export default function TrackDetailPage() {
  const { trackId } = useParams();
  const track = getTrack(trackId);
  const navigate = useNavigate();
  const { favorites } = useFavorites();
  const [addOpen, setAddOpen] = useState(false);
  const currentId = useBackingTrackPlayer((s) => s.track?.id);
  const isPlaying = useBackingTrackPlayer((s) => s.isPlaying);
  const open = useBackingTrackPlayer((s) => s.open);
  const togglePlay = useBackingTrackPlayer((s) => s.togglePlay);

  if (!track)
    return (
      <EmptyState
        title={tr('Track not found')}
        description={tr("This backing track doesn't exist in the library.")}
        action={
          <Link to="/backing-tracks" className="font-semibold text-amber hover:underline">
            {tr('Back to the library')}
          </Link>
        }
      />
    );

  const isCurrent = currentId === track.id;
  const fav = favorites.has(track.id);

  return (
    <div className="space-y-5">
      <Link to="/backing-tracks" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> {tr('Backing tracks')}
      </Link>

      <section className="card flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        <TrackCover track={track} className="w-full max-w-[220px] self-center sm:w-48 sm:self-start" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">{track.genre}</Badge>
            <Badge>{track.mood}</Badge>
            <StemsBadge track={track} />
            <SampleTag>{tr('Original demo')}</SampleTag>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{track.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{track.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-8">
            {[
              [tr('Key'), formatKey(track)],
              [tr('Tempo'), `${track.bpm} BPM`],
              [tr('Time'), formatTimeSignature(track)],
              [tr('Length'), formatTime(track.durationSec)],
              [tr('Bars'), String(track.bars)],
              [tr('Feel'), track.feel],
              [tr('Difficulty'), tr(track.difficulty)],
              [tr('Level'), tr(track.skillLevel)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line bg-elevated/50 px-2.5 py-2">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-subtle">{k}</dt>
                <dd className={cn('truncate text-sm font-semibold', [tr('Tempo'), tr('Time'), tr('Length'), tr('Bars')].includes(k) && 'font-mono')}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" icon={isCurrent && isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={() => (isCurrent ? void togglePlay() : void open(track.id, { autoplay: true }))}>
              {isCurrent && isPlaying ? tr('Pause') : tr('Play')}
            </Button>
            <Button
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => {
                if (!isCurrent) void open(track.id);
                navigate(`/jam-studio?track=${track.id}`);
              }}
            >
              {tr('Open in Jam Studio')}
            </Button>
            <Button variant={fav ? 'blue' : 'secondary'} icon={<Heart className={cn('h-4 w-4', fav && 'fill-current')} />} onClick={() => void toggleFavorite(track.id)} aria-pressed={fav}>
              {fav ? tr('Favorited') : tr('Favorite')}
            </Button>
            <Button icon={<ListPlus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
              {tr('Add to playlist')}
            </Button>
            <OfflineButton track={track} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
        <section className="card p-4 sm:p-5" aria-labelledby="chart-h">
          <h2 id="chart-h" className="mb-1 font-bold">
            {tr('Chord chart')}
          </h2>
          <p className="mb-3 text-xs text-muted">
            {tr('{bars} bars of {signature} · one cell per bar · loops back to bar 1', { bars: track.bars, signature: formatTimeSignature(track) })}
          </p>
          <ChordChart track={track} />
        </section>

        <div className="space-y-5">
          <section className="card p-4" aria-labelledby="stems-h">
            <h2 id="stems-h" className="mb-2 flex items-center gap-2 font-bold">
              <Layers className="h-4 w-4 text-amber" /> {tr('Audio')}
            </h2>
            {track.stems.length ? (
              <>
                <p className="mb-2 text-sm text-muted">{tr('Real isolated stems (rendered separately, sample-aligned) — mix, mute or solo them in Jam Studio:')}</p>
                <ul className="space-y-1">
                  {track.stems.map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded-lg bg-elevated px-2.5 py-1.5 text-sm">
                      <span className="font-semibold">{s.label}</span>
                      <span className="font-mono text-xs text-muted">{(s.bytes / 1024).toFixed(0)} KB</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="mb-2 text-sm text-muted">{tr("Full mix only — this track has no isolated stems, so individual instruments can't be muted.")}</p>
                <p className="text-xs text-subtle">{tr('In the mix: {arrangement}', { arrangement: track.arrangement.join(', ') })}</p>
              </>
            )}
          </section>

          <section className="card p-4" aria-labelledby="scales-h">
            <h2 id="scales-h" className="mb-2 flex items-center gap-2 font-bold">
              <Scale className="h-4 w-4 text-amber" /> {tr('Scales that fit')}
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {track.scales.map((s) => (
                <li key={s}>
                  <Badge>{prettyNote(s)}</Badge>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-1">
              {track.tags.map((t) => (
                <span key={t} className="rounded-md bg-elevated px-1.5 py-0.5 text-[11px] text-muted">
                  #{t}
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section className="card p-4 sm:p-5" aria-labelledby="tips-h">
        <h2 id="tips-h" className="mb-3 font-bold">
          {tr('Practice tips by instrument')}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {INSTRUMENTS.map((i) => (
            <div key={i.id} className={cn('rounded-xl border border-line p-3', track.instrumentFocus.includes(i.id) && 'border-amber/40 bg-amber-soft')}>
              <h3 className="mb-1 text-sm font-bold">{i.label}</h3>
              <p className="text-sm text-muted">{prettyNote(track.tips[i.id as keyof BackingTrack['tips']])}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-xs text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {trx("{heading} {license}. Composed and synthesised from scratch by MUSORA's generator script ({script}) — tempo, key, time signature and chords are exact because the same data renders the audio.", { heading: <span className="font-semibold text-fg">{tr('License:')}</span>, license: track.license, script: <code className="font-mono">scripts/generate-backing-tracks.mjs</code> })}
        </p>
      </section>

      <AddToPlaylistModal track={track} open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
