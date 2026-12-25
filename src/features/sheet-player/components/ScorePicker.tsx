import { useRef } from 'react';
import { FileMusic, Guitar, Piano, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, SampleTag } from '@/components/ui/display';
import { Lyre } from '@/components/icons/Lyre';
import { Violin } from '@/components/icons/Violin';
import { cn } from '@/utils/cn';
import { SAMPLE_SCORES, type SampleScore } from '../catalog';
import type { RecentImport } from '../prefs';

interface ScorePickerProps {
  currentId?: string;
  recent: RecentImport[];
  busy: boolean;
  onPickSample: (s: SampleScore) => void;
  onImportFile: (f: File) => void;
  onOpenRecent: (r: RecentImport) => void;
  onForgetRecent: (id: string) => void;
}

const INSTRUMENT_LABEL: Record<SampleScore['instrument'], string> = { piano: 'Piano', treble: 'Treble clef', bass: 'Bass clef', guitar: 'Guitar + TAB', lyre: 'Lyre harp', violin: 'Violin' };

export function ScorePicker({ currentId, recent, busy, onPickSample, onImportFile, onOpenRecent, onForgetRecent }: ScorePickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-5">
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-subtle">Bundled samples</h3>
          <SampleTag>Sample scores</SampleTag>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SAMPLE_SCORES.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPickSample(s)}
                className={cn(
                  'flex h-full w-full flex-col gap-1 rounded-xl border bg-elevated/40 p-3 text-left transition-colors hover:border-line-strong hover:bg-elevated disabled:opacity-50',
                  currentId === s.id ? 'border-amber/60 ring-1 ring-amber/40' : 'border-line',
                )}
              >
                <span className="flex items-center gap-2 text-sm font-bold text-fg">
                  {s.instrument === 'guitar' ? <Guitar className="h-4 w-4 shrink-0 text-amber" /> : s.instrument === 'lyre' ? <Lyre className="h-4 w-4 shrink-0 text-amber" /> : s.instrument === 'violin' ? <Violin className="h-4 w-4 shrink-0 text-amber" /> : s.format === 'midi' ? <FileMusic className="h-4 w-4 shrink-0 text-amber" /> : <Piano className="h-4 w-4 shrink-0 text-amber" />}
                  <span className="truncate">{s.title}</span>
                </span>
                <span className="truncate text-xs text-muted">{s.composer}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <Badge tone={s.difficulty === 'beginner' ? 'green' : s.difficulty === 'easy' ? 'blue' : 'amber'}>{s.difficulty}</Badge>
                  <Badge>{INSTRUMENT_LABEL[s.instrument]}</Badge>
                  <Badge>{s.format === 'midi' ? 'MIDI · piano roll' : 'MusicXML'}</Badge>
                </span>
                <span className="text-xs text-muted">{s.description}</span>
                <span className="text-[11px] text-subtle">License: {s.license}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-subtle">Import your own</h3>
        <div className="rounded-xl border border-dashed border-line-strong p-4 text-sm">
          <p className="text-muted">
            MusicXML (<span className="font-mono text-fg">.musicxml</span>, <span className="font-mono text-fg">.xml</span>, <span className="font-mono text-fg">.mxl</span>) or MIDI (<span className="font-mono text-fg">.mid</span>, <span className="font-mono text-fg">.midi</span>). Files stay on this device.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".musicxml,.xml,.mid,.midi,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,audio/midi,audio/x-midi"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onImportFile(f);
            }}
          />
          <Button className="mt-3" variant="primary" icon={<Upload className="h-4 w-4" />} disabled={busy} onClick={() => fileRef.current?.click()}>
            Choose file…
          </Button>
        </div>
        {recent.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-lg border border-line bg-elevated/40 pl-3">
                <button type="button" disabled={busy} className="min-w-0 flex-1 truncate py-2 text-left text-sm font-semibold hover:text-amber" onClick={() => onOpenRecent(r)}>
                  {r.name}
                  <span className="ml-2 text-xs font-normal text-subtle">{r.kind === 'midi' ? 'MIDI' : 'MusicXML'} · recent</span>
                </button>
                <button type="button" aria-label={`Forget ${r.name}`} className="grid h-9 w-9 place-items-center text-subtle hover:text-fg" onClick={() => onForgetRecent(r.id)}>
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
