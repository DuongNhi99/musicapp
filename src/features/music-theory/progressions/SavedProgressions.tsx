import { useLiveQuery } from 'dexie-react-hooks';
import { FolderOpen, Trash } from 'lucide-react';
import { db, type SavedProgression } from '@/services/storage/db';
import { IconButton } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/feedback/States';
import { toast } from '@/components/feedback/toast';
import { pretty } from '@/utils/music/notes';
import { formatRelative } from '@/utils/format';
import { GENRE_LABEL, type Genre } from './templates';
import { tr } from '@/i18n';
import { keyName } from '@/utils/music/keys';

/** Saved rows may carry per-chord beat lengths (stored alongside the shared schema). */
export type SavedProgressionRow = SavedProgression & { beats?: number[] };

export function SavedProgressions({ onLoad }: { onLoad: (row: SavedProgressionRow) => void }) {
  const rows = useLiveQuery(() => db.savedProgressions.orderBy('createdAt').reverse().limit(30).toArray(), []);

  const remove = async (row: SavedProgressionRow) => {
    if (row.id === undefined) return;
    await db.savedProgressions.delete(row.id);
    toast.info(tr('Progression deleted'), row.name);
  };

  return (
    <Panel title={tr('Saved progressions')}>
      {rows === undefined ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title={tr('Nothing saved yet')} description={tr('Generate a progression you like and press Save — it stays on this device.')} className="py-6" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{r.name}</div>
                <div className="truncate text-xs text-muted">
                  {keyName(pretty(r.key), r.mode)} · {GENRE_LABEL[r.genre as Genre] ?? r.genre} · <span className="font-mono tabular">{r.bpm} BPM</span> · {formatRelative(r.createdAt)}
                </div>
                <div className="truncate font-mono text-[11px] text-subtle">{r.chords.slice(0, 8).map(pretty).join(' – ')}{r.chords.length > 8 ? ' …' : ''}</div>
              </div>
              <IconButton label={tr('Load {name}', { name: r.name })} size="sm" onClick={() => onLoad(r)}>
                <FolderOpen className="h-4 w-4" />
              </IconButton>
              <IconButton label={tr('Delete {name}', { name: r.name })} size="sm" onClick={() => void remove(r)} className="hover:text-red">
                <Trash className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
