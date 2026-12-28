import { AlertTriangle, Volume2 } from 'lucide-react';
import { useAudio } from '@/stores/audioStore';
import { Button } from '@/components/ui/Button';
import { tr } from '@/i18n';

/** Explains audio state: browsers require a tap before sound; also surfaces errors. */
export function AudioStatusBanner() {
  const status = useAudio((s) => s.status);
  const error = useAudio((s) => s.error);
  const ensureStarted = useAudio((s) => s.ensureStarted);

  if (status === 'unsupported' || status === 'error') {
    return (
      <div role="alert" className="flex items-center gap-2 border-b border-red/30 bg-red-soft px-4 py-2 text-sm">
        <AlertTriangle className="h-4 w-4 shrink-0 text-red" />
        <span className="flex-1">{tr('{error} Visual tools still work.', { error: error ?? tr('Audio is unavailable in this browser.') })}</span>
        {status === 'error' && (
          <Button size="sm" variant="ghost" onClick={() => void ensureStarted()}>
            {tr('Retry')}
          </Button>
        )}
      </div>
    );
  }
  if (status === 'suspended') {
    return (
      <div role="status" className="flex items-center gap-2 border-b border-line bg-elevated px-4 py-2 text-sm">
        <Volume2 className="h-4 w-4 shrink-0 text-amber" />
        <span className="flex-1">{tr('Audio is paused by the browser.')}</span>
        <Button size="sm" variant="primary" onClick={() => void ensureStarted()}>
          {tr('Resume audio')}
        </Button>
      </div>
    );
  }
  return null;
}
