import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, ListMusic, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/controls';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { getTrack } from '@/data/backing-tracks/tracks';
import type { Playlist } from '@/services/storage/db';
import { formatTime } from '@/services/backing-tracks/timing';
import { useBackingTrackPlayer } from '../useBackingTrackPlayer';
import { createPlaylist, deletePlaylist, moveInPlaylist, playlistTrackIds, removeFromPlaylist, renamePlaylist, usePlaylists } from '../useTrackLibrary';
import { TrackCover } from './TrackCover';
import { tr, trn } from '@/i18n';

export function PlaylistsPanel() {
  const { playlists, loaded } = usePlaylists();
  const [name, setName] = useState('');
  return (
    <div className="space-y-4">
      <form
        className="flex max-w-md items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await createPlaylist(name);
          toast.success(tr('Playlist created'), name.trim());
          setName('');
        }}
      >
        <TextInput label={tr('New playlist')} value={name} onChange={setName} placeholder={tr('e.g. Blues practice')} className="flex-1" />
        <Button type="submit" variant="primary" icon={<Plus className="h-4 w-4" />} disabled={!name.trim()}>
          {tr('Create')}
        </Button>
      </form>
      {loaded && playlists.length === 0 && (
        <EmptyState icon={<ListMusic className="h-6 w-6" />} title={tr('No playlists yet')} description={tr("Create a playlist, then add tracks from any track card (the list-plus button) or a track's detail page.")} />
      )}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {playlists.map((p) => (
          <PlaylistCard key={p.id} playlist={p} />
        ))}
      </div>
    </div>
  );
}

function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(playlist.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const playQueue = useBackingTrackPlayer((s) => s.playQueue);
  const ids = playlistTrackIds(playlist);
  const total = ids.reduce((a, id) => a + (getTrack(id)?.durationSec ?? 0), 0);
  const id = playlist.id!;

  return (
    <section className="card p-3 sm:p-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        {editing ? (
          <form
            className="flex flex-1 items-end gap-1"
            onSubmit={async (e) => {
              e.preventDefault();
              await renamePlaylist(id, name);
              setEditing(false);
            }}
          >
            <TextInput label={tr('Playlist name')} hideLabel value={name} onChange={setName} className="flex-1" />
            <IconButton type="submit" label={tr('Save name')} variant="secondary">
              <Check className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={tr('Cancel rename')}
              onClick={() => {
                setName(playlist.name);
                setEditing(false);
              }}
            >
              <X className="h-4 w-4" />
            </IconButton>
          </form>
        ) : (
          <div className="min-w-0">
            <h3 className="truncate font-bold">{playlist.name}</h3>
            <p className="text-xs text-muted">
              {trn('{n} track', '{n} tracks', ids.length)} · <span className="font-mono">{formatTime(total)}</span>
            </p>
          </div>
        )}
        {!editing && (
          <div className="flex shrink-0 items-center gap-1">
            <Button size="sm" variant="primary" icon={<Play className="h-4 w-4" />} disabled={!ids.length} onClick={() => void playQueue(ids, 0)}>
              {tr('Play all')}
            </Button>
            <IconButton size="sm" label={tr('Rename playlist')} onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" />
            </IconButton>
            <IconButton size="sm" label={tr('Delete playlist')} onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </div>
        )}
      </header>
      {ids.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-subtle">{tr('Empty — add tracks with the list-plus button on any track.')}</p>
      ) : (
        <ol className="space-y-1">
          {playlist.trackIds.map((tid, i) => {
            const t = getTrack(tid);
            if (!t) return null;
            return (
              <li key={`${tid}-${i}`} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-elevated">
                <span className="w-5 text-right font-mono text-xs text-subtle">{i + 1}</span>
                <TrackCover track={t} className="h-9 w-9" rounded="rounded-md" label={false} />
                <Link to={`/backing-tracks/${t.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-amber">
                  {t.title}
                  <span className="ml-2 text-xs font-normal text-muted">
                    {t.genre} · <span className="font-mono">{t.bpm} BPM</span>
                  </span>
                </Link>
                <IconButton size="sm" label={tr('Play from {title}', { title: t.title })} onClick={() => void playQueue(ids, ids.indexOf(tid))}>
                  <Play className="h-4 w-4" />
                </IconButton>
                <IconButton size="sm" label={tr('Move up')} disabled={i === 0} onClick={() => void moveInPlaylist(id, i, i - 1)}>
                  <ArrowUp className="h-4 w-4" />
                </IconButton>
                <IconButton size="sm" label={tr('Move down')} disabled={i === playlist.trackIds.length - 1} onClick={() => void moveInPlaylist(id, i, i + 1)}>
                  <ArrowDown className="h-4 w-4" />
                </IconButton>
                <IconButton size="sm" label={tr('Remove {title} from playlist', { title: t.title })} onClick={() => void removeFromPlaylist(id, i)}>
                  <X className="h-4 w-4" />
                </IconButton>
              </li>
            );
          })}
        </ol>
      )}
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={tr('Delete playlist?')}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              {tr('Cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deletePlaylist(id);
                setConfirmDelete(false);
                toast.info(tr('Playlist deleted'), playlist.name);
              }}
            >
              {tr('Delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {tr('“{name}” will be deleted. The tracks themselves stay in your library.', { name: playlist.name })}
        </p>
      </Modal>
    </section>
  );
}
