import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Circle, Play, Square, Save, Trash2, ListMusic } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { db, type SavedRecording } from '@/services/storage/db';
import type { Recording } from '@/services/audio/NoteRecorder';
import { formatClock, formatRelative } from '@/utils/format';
import { toast } from '@/components/feedback/toast';
import { useAudio } from '@/stores/audioStore';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/feedback/States';

export interface RecorderApi {
  isRecording: boolean;
  isPlaying: boolean;
  recording: Recording | null;
  start: () => void;
  stop: () => void;
  play: (rec?: Recording) => void;
  stopPlayback: () => void;
  load: (rec: Recording) => void;
}

/** Record / play back / save note performances for any note-based instrument. */
export function RecorderPanel({ api, instrument, preset, elapsed }: { api: RecorderApi; instrument: string; preset: string; elapsed: number }) {
  const ensureStarted = useAudio((s) => s.ensureStarted);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const saved = useLiveQuery(() => db.recordings.where('instrument').equals(instrument).reverse().sortBy('createdAt'), [instrument]);
  const noteCount = api.recording ? api.recording.events.filter((e) => e.type === 'on').length : 0;

  const save = async () => {
    if (!api.recording || !noteCount) return;
    const name = `${instrument[0].toUpperCase()}${instrument.slice(1)} take ${(saved?.length ?? 0) + 1}`;
    try {
      await db.recordings.add({ name, instrument, preset, events: api.recording.events, duration: api.recording.duration, createdAt: Date.now() });
      toast.success('Recording saved', name);
    } catch {
      toast.error('Could not save recording', 'Storage may be full or unavailable.');
    }
  };

  return (
    <Panel
      title="Recorder"
      action={
        <Button size="sm" variant="ghost" icon={<ListMusic className="h-4 w-4" />} onClick={() => setLibraryOpen(true)}>
          Saved ({saved?.length ?? 0})
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {api.isRecording ? (
          <Button variant="danger" icon={<Square className="h-4 w-4" />} onClick={api.stop}>
            Stop
          </Button>
        ) : (
          <Button
            variant="secondary"
            icon={<Circle className="h-4 w-4 fill-red text-red" />}
            onClick={async () => {
              await ensureStarted();
              api.start();
            }}
            disabled={api.isPlaying}
          >
            Record
          </Button>
        )}
        {api.isPlaying ? (
          <Button icon={<Square className="h-4 w-4" />} onClick={api.stopPlayback}>
            Stop playback
          </Button>
        ) : (
          <Button
            icon={<Play className="h-4 w-4" />}
            onClick={async () => {
              await ensureStarted();
              api.play();
            }}
            disabled={!noteCount || api.isRecording}
          >
            Play
          </Button>
        )}
        <IconButton label="Save recording" variant="secondary" onClick={save} disabled={!noteCount || api.isRecording}>
          <Save className="h-4 w-4" />
        </IconButton>
        <span className="ml-auto font-mono text-sm tabular text-muted" aria-live="polite">
          {api.isRecording ? (
            <span className="text-red">● REC {formatClock(elapsed)}</span>
          ) : noteCount ? (
            `${noteCount} notes · ${formatClock(api.recording!.duration)}`
          ) : (
            'No take yet'
          )}
        </span>
      </div>
      <Modal open={libraryOpen} onClose={() => setLibraryOpen(false)} title="Saved recordings" variant="drawer">
        {!saved?.length ? (
          <EmptyState title="No saved recordings" description="Record a take and press save — it stays on this device." />
        ) : (
          <ul className="space-y-2">
            {saved.map((r: SavedRecording) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl border border-line bg-elevated p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{r.name}</p>
                  <p className="text-xs text-muted">
                    {r.events.filter((e) => e.type === 'on').length} notes · {formatClock(r.duration)} · {formatRelative(r.createdAt)}
                  </p>
                </div>
                <IconButton
                  label={`Play ${r.name}`}
                  variant="secondary"
                  onClick={async () => {
                    await ensureStarted();
                    const rec = { events: r.events, duration: r.duration };
                    api.load(rec);
                    api.play(rec);
                    setLibraryOpen(false);
                  }}
                >
                  <Play className="h-4 w-4" />
                </IconButton>
                <IconButton label={`Delete ${r.name}`} variant="ghost" onClick={() => r.id && db.recordings.delete(r.id)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </Panel>
  );
}
