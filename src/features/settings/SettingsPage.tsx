import { useEffect, useRef, useState } from 'react';
import { Settings as SettingsIcon, Download, Upload, Trash2, Smartphone, HardDrive, Moon, Sun, RotateCcw, Wifi, WifiOff } from 'lucide-react';
import { useSettings, type FocusInstrument, type SkillLevel, DEFAULT_SETTINGS, restoreSettingsFromDb } from '@/stores/settingsStore';
import { exportAllData, importAllData, resetAllData } from '@/services/storage/db';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Segmented, Select, Slider, TextInput, Toggle } from '@/components/ui/controls';
import { PageHeader, Badge } from '@/components/ui/display';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/components/feedback/toast';
import { useOnline } from '@/hooks/useMediaQuery';
import { usePwaInstall } from '@/app/providers/usePwaInstall';

const LEVELS: SkillLevel[] = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'];
const FOCUS: { value: FocusInstrument; label: string }[] = [
  { value: 'guitar', label: 'Guitar' },
  { value: 'piano', label: 'Piano / keys' },
  { value: 'bass', label: 'Bass' },
  { value: 'drums', label: 'Drums' },
  { value: 'ukulele', label: 'Ukulele' },
  { value: 'lyre', label: 'Lyre harp' },
  { value: 'violin', label: 'Violin' },
  { value: 'voice', label: 'Voice' },
  { value: 'other', label: 'Other' },
];

export default function SettingsPage() {
  const s = useSettings();
  const online = useOnline();
  const { canInstall, install, installed } = usePwaInstall();
  const [confirmReset, setConfirmReset] = useState(false);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refreshStorage = async () => {
    if (!navigator.storage?.estimate) return;
    const est = await navigator.storage.estimate();
    const persisted = (await navigator.storage.persisted?.()) ?? false;
    setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
  };
  useEffect(() => {
    void refreshStorage();
  }, []);

  const doExport = async () => {
    try {
      const data = await exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `musora-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup downloaded', 'Progress, recordings, patterns, saved items and settings.');
    } catch (e) {
      toast.error('Export failed', (e as Error).message);
    }
  };

  const doImport = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      await importAllData(json, 'replace');
      await restoreSettingsFromDb();
      toast.success('Backup restored');
      void refreshStorage();
    } catch (e) {
      toast.error('Import failed', (e as Error).message);
    }
  };

  const doReset = async () => {
    await resetAllData();
    s.reset();
    setConfirmReset(false);
    toast.success('All local data erased');
    void refreshStorage();
  };

  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Preferences are stored on this device only. There is no account or cloud sync." icon={<SettingsIcon className="h-5 w-5" />} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="You">
          <div className="space-y-3">
            <TextInput label="Display name" value={s.displayName} onChange={(v) => s.set('displayName', v.slice(0, 40))} placeholder="Optional" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select label="Main instrument" value={s.focusInstrument} onChange={(v) => s.set('focusInstrument', v)} options={FOCUS} />
              <Select label="Skill level" value={s.skillLevel} onChange={(v) => s.set('skillLevel', v)} options={LEVELS.map((l) => ({ value: l, label: l }))} />
            </div>
            <Slider label="Daily practice goal" value={s.dailyGoalMinutes} min={5} max={120} step={5} onChange={(v) => s.set('dailyGoalMinutes', v)} format={(v) => `${v} min`} />
          </div>
        </Panel>

        <Panel title="Appearance & notation">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">Theme</span>
              <Segmented
                label="Theme"
                value={s.theme}
                onChange={(v) => s.set('theme', v)}
                options={[
                  { value: 'dark', label: <span className="flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" />Dark</span> },
                  { value: 'light', label: <span className="flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" />Light</span> },
                ]}
              />
            </div>
            <Toggle label="Prefer flat note names" description="Show D♭ instead of C♯ for black keys" checked={s.preferFlats} onChange={(v) => s.set('preferFlats', v)} />
            <Toggle label="Computer-key hints on piano" checked={s.showKeyboardHints} onChange={(v) => s.set('showKeyboardHints', v)} />
            <Toggle label="Show note labels by default" checked={s.showNoteLabels} onChange={(v) => s.set('showNoteLabels', v)} />
          </div>
        </Panel>

        <Panel title="Audio">
          <div className="space-y-3">
            <Slider label="Master volume" value={s.masterVolume} min={0} max={1} step={0.01} onChange={(v) => s.set('masterVolume', v)} format={(v) => `${Math.round(v * 100)}%`} />
            <Slider label="Tuner reference (A4)" value={s.referencePitch} min={415} max={466} onChange={(v) => s.set('referencePitch', v)} format={(v) => `${v} Hz`} />
            <p className="text-xs text-muted">Browsers only allow sound after you interact with the page. MUSORA unlocks audio on your first tap or key press.</p>
          </div>
        </Panel>

        <Panel title="App & offline">
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">{online ? <Wifi className="h-4 w-4 text-green" /> : <WifiOff className="h-4 w-4 text-amber" />} Network</span>
              <Badge tone={online ? 'green' : 'amber'}>{online ? 'Online' : 'Offline'}</Badge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-blue" /> Install as app
              </span>
              {installed ? (
                <Badge tone="green">Installed</Badge>
              ) : canInstall ? (
                <Button size="sm" variant="primary" onClick={install}>
                  Install
                </Button>
              ) : (
                <span className="text-right text-xs text-muted">Use your browser menu → “Install app” / “Add to Home Screen”</span>
              )}
            </div>
            {storage && (
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-muted" /> Storage used
                  </span>
                  <span className="font-mono text-xs">
                    {mb(storage.usage)} / {mb(storage.quota)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">{storage.persisted ? 'Storage is persistent (won’t be auto-cleared).' : 'Browser may clear data under storage pressure.'}</span>
                  {!storage.persisted && navigator.storage?.persist && (
                    <Button
                      size="sm"
                      onClick={async () => {
                        const ok = await navigator.storage.persist();
                        toast[ok ? 'success' : 'info'](ok ? 'Storage made persistent' : 'The browser declined persistent storage');
                        void refreshStorage();
                      }}
                    >
                      Make persistent
                    </Button>
                  )}
                </div>
              </div>
            )}
            <p className="text-xs text-muted">Instruments, theory tools, sample lessons and sheet music are cached for offline use after the first visit. Backing tracks are available offline only after you choose “Save offline”.</p>
          </div>
        </Panel>

        <Panel title="Your data" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Button icon={<Download className="h-4 w-4" />} onClick={doExport}>
              Export backup (JSON)
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
              Import backup
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void doImport(f);
                e.target.value = '';
              }}
            />
            <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => s.patch({ ...DEFAULT_SETTINGS, onboardingDone: false })}>
              Reset preferences & replay intro
            </Button>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
              Erase all data
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted">Backups include practice history, lesson progress, recordings, drum patterns, saved chords/progressions, playlists and preferences. Importing replaces current data.</p>
        </Panel>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Erase all data?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={doReset}>
              Erase everything
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">This permanently deletes all practice history, progress, recordings and saved items on this device. Consider exporting a backup first.</p>
      </Modal>
    </div>
  );
}
