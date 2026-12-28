import { useState } from 'react';
import { Check, ListPlus, Plus } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/controls';
import { toast } from '@/components/feedback/toast';
import type { BackingTrack } from '@/services/backing-tracks/types';
import { addToPlaylist, createPlaylist, usePlaylists } from '../useTrackLibrary';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export function AddToPlaylistModal({ track, open, onClose }: { track: BackingTrack | null; open: boolean; onClose: () => void }) {
  const { playlists } = usePlaylists();
  const [name, setName] = useState('');
  if (!track) return null;
  return (
    <Modal open={open} onClose={onClose} title={tr('Add to playlist')} size="sm">
      <p className="mb-3 text-sm text-muted">
        {trx('Add {title} to:', { title: <span className="font-semibold text-fg">{track.title}</span> })}
      </p>
      {playlists.length === 0 && <p className="mb-3 text-sm text-subtle">{tr('No playlists yet — create one below.')}</p>}
      <ul className="mb-4 space-y-1.5">
        {playlists.map((p) => {
          const has = p.trackIds.includes(track.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={has}
                onClick={async () => {
                  if (p.id === undefined) return;
                  await addToPlaylist(p.id, track.id);
                  toast.success(tr('Added to playlist'), p.name);
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-elevated px-3 py-2.5 text-left text-sm font-semibold hover:border-line-strong disabled:opacity-60"
              >
                <span className="truncate">{p.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted">
                  {has ? <Check className="h-4 w-4 text-green" /> : <ListPlus className="h-4 w-4" />}
                  {tr('{count} tracks', { count: p.trackIds.length })}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await createPlaylist(name, [track.id]);
          toast.success(tr('Playlist created'), name.trim());
          setName('');
          onClose();
        }}
      >
        <TextInput label={tr('New playlist')} value={name} onChange={setName} placeholder={tr('e.g. Warm-up jams')} className="flex-1" />
        <Button type="submit" variant="primary" icon={<Plus className="h-4 w-4" />} disabled={!name.trim()}>
          {tr('Create')}
        </Button>
      </form>
    </Modal>
  );
}
