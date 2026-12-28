import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Moon, Search, Sun, CornerDownLeft, VolumeX, Volume2 } from 'lucide-react';
import { NAV_ITEMS, QUICK_LINKS } from './navItems';
import { useSettings } from '@/stores/settingsStore';
import { useAudio } from '@/stores/audioStore';
import { audioBus } from '@/services/audio/audioBus';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';
import { searchKey } from '@/utils/format';

interface Command {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const theme = useSettings((s) => s.theme);
  const setSetting = useSettings((s) => s.set);
  const muted = useAudio((s) => s.muted);
  const setMuted = useAudio((s) => s.setMuted);

  const commands: Command[] = useMemo(
    () => [
      ...[...NAV_ITEMS, ...QUICK_LINKS].map((n) => ({ id: n.to, label: n.label, hint: n.description, icon: n.icon, run: () => navigate(n.to) })),
      { id: 'theme', label: theme === 'dark' ? tr('Switch to light theme') : tr('Switch to dark theme'), hint: tr('Appearance'), icon: theme === 'dark' ? Sun : Moon, run: () => setSetting('theme', theme === 'dark' ? 'light' : 'dark') },
      { id: 'mute', label: muted ? tr('Unmute audio') : tr('Mute all audio'), hint: tr('Audio'), icon: muted ? Volume2 : VolumeX, run: () => setMuted(!muted) },
      { id: 'panic', label: tr('Stop all sounding notes'), hint: tr('Audio panic'), icon: VolumeX, run: () => audioBus.stopAll() },
    ],
    [navigate, theme, setSetting, muted, setMuted],
  );

  const results = useMemo(() => {
    const q = searchKey(query.trim());
    if (!q) return commands;
    return commands.filter((c) => searchKey(c.label).includes(q) || searchKey(c.hint).includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  if (!open) return null;

  const run = (c?: Command) => {
    if (!c) return;
    onClose();
    c.run();
  };

  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-start justify-center p-3 pt-safe-3 sm:pt-[10vh]" data-modal-open="true">
      <div className="absolute inset-0 bg-black/55 animate-fade-in" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={tr('Command palette')} className="relative w-full max-w-lg animate-slide-up overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="h-4 w-4 text-subtle" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(results[index]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder={tr('Go to a tool or run an action…')}
            className="h-12 min-w-0 flex-1 bg-transparent text-field outline-none placeholder:text-subtle"
            aria-label={tr('Search commands')}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[index] ? `cmd-${index}` : undefined}
          />
        </div>
        <ul id="palette-list" role="listbox" className="max-h-[50dvh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">{tr('No matches')}</li>}
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${i}`}
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onClick={() => run(c)}
              className={cn('flex cursor-pointer items-center gap-3 min-h-tap-md rounded-lg px-3 py-2', i === index ? 'bg-elevated' : '')}
            >
              <c.icon className="h-4 w-4 text-amber" />
              <span className="flex-1 text-sm font-semibold">{c.label}</span>
              <span className="hidden text-xs text-subtle sm:block">{c.hint}</span>
              {i === index && <CornerDownLeft className="h-3.5 w-3.5 text-subtle" />}
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
