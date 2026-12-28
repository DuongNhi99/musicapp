import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useMatches } from 'react-router-dom';
import { Search, WifiOff, Volume2, VolumeX } from 'lucide-react';
import { Sidebar } from '@/components/navigation/Sidebar';
import { BottomNav } from '@/components/navigation/BottomNav';
import { CommandPalette } from '@/components/navigation/CommandPalette';
import { Logo } from '@/components/navigation/Logo';
import { Toaster } from '@/components/feedback/toast';
import { PageSkeleton } from '@/components/feedback/States';
import { ErrorBoundary } from '@/app/providers/ErrorBoundary';
import { UpdatePrompt } from '@/app/providers/UpdatePrompt';
import { AudioStatusBanner } from '@/app/providers/AudioStatusBanner';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { useMiniPlayerFlag } from '@/features/backing-tracks/miniPlayerFlag';
import { audioBus } from '@/services/audio/audioBus';
import { useIsShort, useOnline } from '@/hooks/useMediaQuery';
import { useAudio } from '@/stores/audioStore';
import { tr } from '@/i18n';

const MiniPlayer = lazy(() => import('@/features/backing-tracks/MiniPlayer').then((m) => ({ default: m.MiniPlayer })));

export function AppLayout() {
  const miniActive = useMiniPlayerFlag((s) => s.active);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('musora-sidebar') === '1');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  // lessons and reviews fill the screen: navigation steps aside until they are closed
  const fullScreen = useMatches().some((m) => (m.handle as { fullScreen?: boolean } | undefined)?.fullScreen);
  const online = useOnline();
  const short = useIsShort();
  const muted = useAudio((s) => s.muted);
  const setMuted = useAudio((s) => s.setMuted);

  // Silence live instruments when navigating away (backing tracks keep playing by design).
  useEffect(() => {
    audioBus.stopAll();
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleSidebar = () => {
    setCollapsed((c) => {
      localStorage.setItem('musora-sidebar', c ? '0' : '1');
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh px-safe" style={{ ['--mini' as string]: miniActive ? '4.75rem' : '0px' }}>
      <a href="#main" className="sr-only z-[100] rounded-lg bg-amber px-3 py-2 font-bold text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {tr('Skip to content')}
      </a>
      {!fullScreen && <Sidebar collapsed={collapsed || short} onToggle={short ? undefined : toggleSidebar} onOpenPalette={() => setPaletteOpen(true)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* mobile / tablet top bar */}
        {!fullScreen && <header className="sticky top-0 z-30 flex h-topbar items-center justify-between gap-2 border-b border-line bg-bg/90 pl-4 pr-2 pt-safe backdrop-blur md:hidden">
          <Logo />
          <div className="flex items-center">
            {!online && (
              <span className="mr-1 flex items-center gap-1 rounded-md bg-elevated px-2 py-1 text-2xs font-semibold text-muted">
                <WifiOff className="h-3.5 w-3.5" /> {tr('Offline')}
              </span>
            )}
            <button type="button" aria-label={muted ? tr('Unmute audio') : tr('Mute audio')} onClick={() => setMuted(!muted)} className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-elevated">
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button type="button" aria-label={tr('Search')} onClick={() => setPaletteOpen(true)} className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-elevated">
              <Search className="h-5 w-5" />
            </button>
          </div>
        </header>}
        {!online && (
          <div className="hidden items-center justify-center gap-2 border-b border-line bg-elevated px-4 py-1.5 text-xs font-semibold text-muted md:flex" role="status">
            <WifiOff className="h-3.5 w-3.5" /> {tr("You're offline — instruments, theory tools and saved lessons still work. Backing tracks play only if saved offline.")}
          </div>
        )}
        <AudioStatusBanner />
        <main id="main" className={fullScreen ? 'flex w-full flex-1 flex-col' : 'mx-auto w-full max-w-[1400px] flex-1 px-4 pb-[calc(var(--bottomnav)+var(--mini)+1.5rem)] pt-4 sm:px-6 sm:pt-6 md:pb-[calc(var(--mini)+3rem)] lg:px-8'}>
          <ErrorBoundary key={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      {miniActive && !fullScreen && (
        <Suspense fallback={null}>
          <MiniPlayer />
        </Suspense>
      )}
      {!fullScreen && <BottomNav />}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <UpdatePrompt />
      <Onboarding />
      <Toaster />
    </div>
  );
}
