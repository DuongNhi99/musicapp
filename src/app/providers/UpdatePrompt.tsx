import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { tr } from '@/i18n';

/** Shows "new version available" and "ready to work offline" notices from the service worker. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.warn('[pwa] service worker registration failed', error);
    },
  });

  if (!needRefresh && !offlineReady) return null;

  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(var(--bottomnav)+var(--mini,0px)+0.75rem)] z-[70] mx-auto flex max-w-md animate-slide-up items-center gap-3 rounded-xl border border-line bg-elevated p-3 shadow-xl md:bottom-6 md:right-6 md:left-auto md:mx-0">
      <RefreshCw className="h-5 w-5 shrink-0 text-blue" />
      <p className="flex-1 text-sm">{needRefresh ? tr('A new version of MUSORA is available.') : tr('MUSORA is ready to work offline.')}</p>
      {needRefresh && (
        <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>
          {tr('Update')}
        </Button>
      )}
      <button
        type="button"
        aria-label={tr('Dismiss')}
        className="-m-2 grid h-10 w-10 shrink-0 place-items-center text-subtle hover:text-fg"
        onClick={() => {
          setNeedRefresh(false);
          setOfflineReady(false);
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
