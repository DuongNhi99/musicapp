import { Link } from 'react-router-dom';
import { AlertTriangle, Flag, Headphones, Info, ListMusic, Play, RotateCcw, Timer, X, TrendingUp, Turtle, Repeat, Music2 } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Segmented, Slider, Stepper, Toggle } from '@/components/ui/controls';
import { Badge, Kbd } from '@/components/ui/display';
import { getTrack, PLAY_ALONG_INSTRUMENTS } from '@/data/backing-tracks/tracks';
import { barSec, beatSec, chordStartSec, formatTime, prettyChord, prettyNote, snapToBeat, transposeChord, transposeKey } from '@/services/backing-tracks/timing';
import type { BackingTrack, PlayAlongInstrument } from '@/services/backing-tracks/types';
import { backingTrackService } from '@/services/backing-tracks/BackingTrackService';
import { cn } from '@/utils/cn';
import { useBackingTrackPlayer, type PracticeMode } from '../useBackingTrackPlayer';
import type { BeatClock } from '../usePlayhead';
import { TrackCover } from './TrackCover';

/* ------------------------------------------------------------------ */
/* Tempo & pitch                                                       */
/* ------------------------------------------------------------------ */

export function TempoPitchPanel({ track }: { track: BackingTrack }) {
  const speed = useBackingTrackPlayer((s) => s.speed);
  const transpose = useBackingTrackPlayer((s) => s.transpose);
  const path = useBackingTrackPlayer((s) => s.path);
  const { setSpeed, setTranspose } = useBackingTrackPlayer.getState();
  const pct = Math.round(speed * 100);
  const curBpm = Math.round(track.bpm * speed * 10) / 10;
  const newKey = transposeKey(track.key, track.mode, transpose);
  return (
    <div className="space-y-4">
      <div>
        <Slider label="Speed" min={50} max={150} step={5} value={pct} onChange={(v) => setSpeed(v / 100)} format={(v) => `${v}%`} />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs text-muted" aria-live="polite">
            Original {track.bpm} BPM → <span className={cn('font-bold', pct !== 100 ? 'text-amber' : 'text-fg')}>{curBpm} BPM</span>
          </p>
          <div className="flex gap-1">
            {[50, 75, 100].map((v) => (
              <Button key={v} size="sm" variant={pct === v ? 'blue' : 'ghost'} onClick={() => setSpeed(v / 100)}>
                {v}%
              </Button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted">Transpose</span>
          <Stepper label="Transpose semitones" min={-12} max={12} value={transpose} onChange={setTranspose} format={(v) => (v > 0 ? `+${v} st` : `${v} st`)} />
        </div>
        <p className="font-mono text-xs text-muted">
          Key {prettyNote(track.key)} {track.mode}
          {transpose !== 0 && (
            <>
              {' '}
              → <span className="font-bold text-amber">{prettyNote(newKey)} {track.mode}</span>
            </>
          )}
        </p>
        {transpose !== 0 && (
          <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTranspose(0)}>
            Reset pitch
          </Button>
        )}
      </div>
      <div className={cn('flex gap-2 rounded-lg border p-2.5 text-xs', path === 'granular' ? 'border-amber/40 bg-amber-soft text-fg' : 'border-line bg-elevated/50 text-muted')} role="note">
        {path === 'granular' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
        <p>
          {path === 'granular' ? (
            <>
              <span className="font-semibold">Granular time-stretch active.</span> Speed and pitch are changed independently by slicing the audio into short overlapping grains (Tone.js GrainPlayer). Expect some phasing, a slightly “watery” tone and softened drum
              hits — more so at extreme settings. Stems stay in sync.
            </>
          ) : (
            <>Playing the original audio untouched (100 % speed, 0 st). Changing speed or pitch switches to a pitch-preserving granular mode with lower audio quality.</>
          )}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Loop & A/B                                                          */
/* ------------------------------------------------------------------ */

export function LoopPanel({ track, snap, onSnapChange }: { track: BackingTrack; snap: boolean; onSnapChange: (v: boolean) => void }) {
  const loopMode = useBackingTrackPlayer((s) => s.loopMode);
  const abA = useBackingTrackPlayer((s) => s.abA);
  const abB = useBackingTrackPlayer((s) => s.abB);
  const loopCount = useBackingTrackPlayer((s) => s.loopCount);
  const { setLoopMode, setA, setB, clearAB } = useBackingTrackPlayer.getState();
  const pos = () => (snap ? snapToBeat(track, backingTrackService.getPosition()) : backingTrackService.getPosition());
  const barOf = (t: number) => ((t - track.downbeatOffsetSec) / barSec(track) + 1).toFixed(2).replace(/\.00$/, '');
  return (
    <div className="space-y-3">
      <Segmented
        label="Repeat mode"
        fullWidth
        value={loopMode}
        onChange={setLoopMode}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'track', label: 'Whole track' },
          { value: 'ab', label: 'A–B' },
        ]}
      />
      <div className="grid grid-cols-3 gap-2">
        <Button size="sm" onClick={() => setA(pos())} title="Set loop start at the playhead ([)">
          Set A <Kbd>[</Kbd>
        </Button>
        <Button size="sm" onClick={() => setB(pos())} title="Set loop end at the playhead (])">
          Set B <Kbd>]</Kbd>
        </Button>
        <Button size="sm" variant="ghost" onClick={clearAB} disabled={abA === null && abB === null}>
          Clear
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 font-mono text-xs">
        <div className="rounded-lg bg-elevated px-2 py-1.5">
          A <span className="text-fg">{abA === null ? '—' : formatTime(abA)}</span> {abA !== null && <span className="text-subtle">bar {barOf(abA)}</span>}
        </div>
        <div className="rounded-lg bg-elevated px-2 py-1.5">
          B <span className="text-fg">{abB === null ? '—' : formatTime(abB)}</span> {abB !== null && <span className="text-subtle">bar {barOf(abB)}</span>}
        </div>
      </div>
      <Toggle label="Snap A/B to nearest beat" checked={snap} onChange={onSnapChange} />
      {loopMode !== 'off' && (
        <p className="text-xs text-muted">
          <Repeat className="mr-1 inline h-3.5 w-3.5" />
          {loopMode === 'ab' ? 'Looping A–B' : 'Looping the whole track'} · loops completed: <span className="font-mono font-bold text-fg">{loopCount}</span>
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Metronome, count-in, fades                                          */
/* ------------------------------------------------------------------ */

export function MetronomePanel({ track }: { track: BackingTrack }) {
  const metronome = useBackingTrackPlayer((s) => s.metronome);
  const countInBars = useBackingTrackPlayer((s) => s.countInBars);
  const fadeIn = useBackingTrackPlayer((s) => s.fadeIn);
  const fadeOut = useBackingTrackPlayer((s) => s.fadeOut);
  const speed = useBackingTrackPlayer((s) => s.speed);
  const { setMetronome, setCountInBars, setFadeIn, setFadeOut } = useBackingTrackPlayer.getState();
  return (
    <div className="space-y-3">
      <Toggle label="Metronome" description={`Clicks on the track's beat grid · ${Math.round(track.bpm * speed * 10) / 10} BPM, ${track.timeSignature[0]}/${track.timeSignature[1]}`} checked={metronome.enabled} onChange={(v) => setMetronome({ enabled: v })} />
      <Slider label="Click volume" min={0} max={1} step={0.05} value={metronome.volume} onChange={(v) => setMetronome({ volume: v })} format={(v) => `${Math.round(v * 100)}%`} disabled={!metronome.enabled} />
      <Toggle label="Accent beat 1" checked={metronome.accent} onChange={(v) => setMetronome({ accent: v })} disabled={!metronome.enabled} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Count-in</span>
        <Segmented
          label="Count-in bars"
          size="sm"
          value={countInBars}
          onChange={setCountInBars}
          options={[
            { value: 0, label: 'Off' },
            { value: 1, label: '1 bar' },
            { value: 2, label: '2 bars' },
          ]}
        />
      </div>
      <Toggle label="Fade in" description="2 s fade when playback starts" checked={fadeIn} onChange={setFadeIn} />
      <Toggle label="Fade out" description="3 s before the end (when not looping) and 1.2 s on Stop" checked={fadeOut} onChange={setFadeOut} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stem mixer                                                          */
/* ------------------------------------------------------------------ */

export function StemMixer({ track }: { track: BackingTrack }) {
  const hasStems = useBackingTrackPlayer((s) => s.hasStems);
  const stems = useBackingTrackPlayer((s) => s.stems);
  const lowered = useBackingTrackPlayer((s) => s.loweredStem);
  const { setStem, resetMixer } = useBackingTrackPlayer.getState();
  if (!hasStems)
    return (
      <div className="rounded-lg border border-dashed border-line-strong p-3 text-sm text-muted">
        <p className="font-semibold text-fg">Full mix only</p>
        <p className="mt-1">This track has no isolated stems, so instruments can't be muted or soloed individually. In the mix: {track.arrangement.join(', ')}.</p>
      </div>
    );
  const anySolo = stems.some((s) => s.solo);
  return (
    <div className="space-y-2">
      {stems.map((s) => {
        const audible = anySolo ? s.solo : !s.muted;
        return (
          <div key={s.id} className={cn('rounded-lg border border-line p-2', !audible && 'opacity-60')}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 truncate text-sm font-semibold">
                {s.label}
                {lowered === s.id && <Badge tone="blue">lowered for play-along</Badge>}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-pressed={s.muted}
                  onClick={() => setStem(s.id, { muted: !s.muted })}
                  className={cn('h-7 w-8 rounded-md border text-xs font-extrabold', s.muted ? 'border-red/40 bg-red-soft text-red' : 'border-line bg-elevated text-muted hover:text-fg')}
                  title={`Mute ${s.label}`}
                  aria-label={`Mute ${s.label}`}
                >
                  M
                </button>
                <button
                  type="button"
                  aria-pressed={s.solo}
                  onClick={() => setStem(s.id, { solo: !s.solo })}
                  className={cn('h-7 w-8 rounded-md border text-xs font-extrabold', s.solo ? 'border-amber/50 bg-amber-soft text-amber' : 'border-line bg-elevated text-muted hover:text-fg')}
                  title={`Solo ${s.label}`}
                  aria-label={`Solo ${s.label}`}
                >
                  S
                </button>
              </div>
            </div>
            <Slider label={`${s.label} volume`} hideLabel min={0} max={1.5} step={0.01} value={s.volume} onChange={(v) => setStem(s.id, { volume: v })} format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        );
      })}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-subtle">Real stems rendered separately; all start on the same audio-clock time (sample-aligned).</p>
        <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={resetMixer}>
          Reset
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Practice modes                                                      */
/* ------------------------------------------------------------------ */

const MODES: { id: PracticeMode; label: string; icon: typeof Play; hint: string }[] = [
  { id: 'free', label: 'Free Jam', icon: Music2, hint: 'No constraints — just jam. Turn on repeat (L) to loop the track endlessly.' },
  { id: 'loop', label: 'Loop a Section', icon: Repeat, hint: 'Repeats the A–B section. Set A and B with the buttons or [ and ].' },
  { id: 'slow', label: 'Slow Practice', icon: Turtle, hint: 'Sets speed to 75 % (granular mode — pitch is kept).' },
  { id: 'ramp', label: 'Tempo Ramp', icon: TrendingUp, hint: 'Raises the speed step by step at loop boundaries until the target.' },
  { id: 'play-along', label: 'Play Along', icon: Headphones, hint: 'Big current / next chord display with tips for your instrument.' },
];

export function PracticePanel({ track }: { track: BackingTrack }) {
  const mode = useBackingTrackPlayer((s) => s.practiceMode);
  const ramp = useBackingTrackPlayer((s) => s.ramp);
  const speed = useBackingTrackPlayer((s) => s.speed);
  const loopCount = useBackingTrackPlayer((s) => s.loopCount);
  const loopMode = useBackingTrackPlayer((s) => s.loopMode);
  const playAlong = useBackingTrackPlayer((s) => s.playAlong);
  const hasStems = useBackingTrackPlayer((s) => s.hasStems);
  const lowered = useBackingTrackPlayer((s) => s.loweredStem);
  const stems = useBackingTrackPlayer((s) => s.stems);
  const seconds = useBackingTrackPlayer((s) => s.practiceSeconds);
  const { setPracticeMode, setRamp, setPlayAlong, resetPracticeTimer } = useBackingTrackPlayer.getState();
  const current = MODES.find((m) => m.id === mode)!;
  const loopsToNext = ramp.everyLoops - (loopCount % ramp.everyLoops);
  const reached = Math.round(speed * 100) === ramp.target;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => setPracticeMode(m.id)}
            className={cn('flex items-center gap-1.5 rounded-lg border px-2 py-2 text-left text-xs font-bold transition-colors', mode === m.id ? 'border-amber bg-amber-soft text-amber' : 'border-line bg-elevated text-muted hover:text-fg')}
          >
            <m.icon className="h-4 w-4 shrink-0" />
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{current.hint}</p>

      {mode === 'ramp' && (
        <div className="space-y-2 rounded-lg border border-line p-2.5">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <RampStepper label="Start" value={ramp.start} min={50} max={150} step={5} suffix="%" onChange={(v) => setRamp({ start: v })} />
            <RampStepper label="Target" value={ramp.target} min={50} max={150} step={5} suffix="%" onChange={(v) => setRamp({ target: v })} />
            <RampStepper label="Step" value={ramp.step} min={1} max={25} step={1} suffix="%" onChange={(v) => setRamp({ step: v })} />
            <RampStepper label="Every" value={ramp.everyLoops} min={1} max={16} step={1} suffix={ramp.everyLoops === 1 ? ' loop' : ' loops'} onChange={(v) => setRamp({ everyLoops: v })} />
          </div>
          <p className="font-mono text-xs text-muted" aria-live="polite">
            Now {Math.round(speed * 100)}% ({Math.round(track.bpm * speed)} BPM) · {reached ? 'target reached' : loopMode === 'off' ? 'turn on a loop to ramp' : `next step in ${loopsToNext} loop${loopsToNext === 1 ? '' : 's'}`}
          </p>
          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setRamp({ start: ramp.start })}>
            Restart ramp at {ramp.start}%
          </Button>
        </div>
      )}

      {mode === 'play-along' && (
        <div className="space-y-2 rounded-lg border border-line p-2.5">
          <span className="block text-xs font-semibold text-muted">Your instrument</span>
          <Segmented<PlayAlongInstrument> label="Play-along instrument" size="sm" value={playAlong} onChange={setPlayAlong} options={PLAY_ALONG_INSTRUMENTS.map((p) => ({ value: p.id, label: p.label.replace(' / keys', '') }))} />
          <p className="text-xs text-muted">
            {!hasStems
              ? 'Full-mix track: nothing can be lowered — try a track with stems to take over a part.'
              : lowered
                ? `Lowered the ${stems.find((s) => s.id === lowered)?.label ?? lowered} stem so you can take over that part.`
                : playAlong === 'vocals'
                  ? 'No vocal stem to lower — sing over the full arrangement.'
                  : `This track has no ${playAlong} stem, so nothing was lowered.`}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 rounded-lg bg-elevated px-2.5 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Timer className="h-4 w-4" /> Session playback time
        </span>
        <span className="flex items-center gap-1">
          <span className="font-mono text-sm font-bold">{formatTime(seconds)}</span>
          <IconButton size="sm" label="Reset session timer" onClick={resetPracticeTimer}>
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>
        </span>
      </div>
    </div>
  );
}

function RampStepper({ label, value, min, max, step, suffix, onChange }: { label: string; value: number; min: number; max: number; step: number; suffix: string; onChange: (v: number) => void }) {
  return (
    <div>
      <span className="mb-0.5 block text-[11px] font-semibold text-subtle">{label}</span>
      <Stepper label={`Ramp ${label.toLowerCase()}`} value={value} min={min} max={max} step={step} onChange={onChange} format={(v) => `${v}${suffix}`} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Play Along display                                                  */
/* ------------------------------------------------------------------ */

export function PlayAlongDisplay({ track, clock }: { track: BackingTrack; clock: BeatClock }) {
  const transpose = useBackingTrackPlayer((s) => s.transpose);
  const inst = useBackingTrackPlayer((s) => s.playAlong);
  const idx = clock.chordIdx < 0 ? 0 : clock.chordIdx;
  const cur = track.chords[idx];
  const nextIdx = (idx + 1) % track.chords.length;
  const next = track.chords[nextIdx];
  const show = (s: string) => prettyChord(transposeChord(s, transpose, track.key, track.mode));
  // beats until the change, from the beat clock (integer beats; exact enough for a countdown)
  const bpb = track.timeSignature[0];
  const curBeatAbs = clock.bar * bpb + clock.beat;
  const nextStartBeat = Math.round(chordStartSec(track, next) / beatSec(track));
  const totalBeats = track.bars * bpb;
  const beatsLeft = (((nextStartBeat - curBeatAbs) % totalBeats) + totalBeats) % totalBeats || totalBeats;
  return (
    <section className="card p-4" aria-label="Play along">
      <div className="flex items-stretch gap-3">
        <div className="flex-1 rounded-xl bg-amber-soft p-3 text-center">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber">Now</div>
          <div className="text-4xl font-extrabold tracking-tight sm:text-5xl" aria-live="polite">
            {show(cur.symbol)}
          </div>
        </div>
        <div className="flex w-[38%] flex-col justify-center rounded-xl bg-elevated p-3 text-center">
          <div className="text-[11px] font-bold uppercase tracking-wider text-subtle">Next · in {beatsLeft}</div>
          <div className="text-2xl font-bold text-muted sm:text-3xl">{show(next.symbol)}</div>
        </div>
      </div>
      <p className="mt-3 flex gap-2 text-sm text-muted">
        <Flag className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
        <span>
          <span className="font-semibold text-fg">{PLAY_ALONG_INSTRUMENTS.find((p) => p.id === inst)?.label}: </span>
          {prettyNote(track.tips[inst])}
          {transpose !== 0 && <span className="text-subtle"> (tips refer to the original key; chords above are transposed.)</span>}
        </span>
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Queue                                                               */
/* ------------------------------------------------------------------ */

export function QueuePanel() {
  const queue = useBackingTrackPlayer((s) => s.queue);
  const queueIndex = useBackingTrackPlayer((s) => s.queueIndex);
  const { open, removeFromQueue } = useBackingTrackPlayer.getState();
  if (!queue.length)
    return (
      <p className="text-sm text-muted">
        The queue is empty. <Link to="/backing-tracks" className="font-semibold text-amber hover:underline">Browse tracks</Link>
      </p>
    );
  return (
    <div>
      <ol className="space-y-1">
        {queue.map((id, i) => {
          const t = getTrack(id);
          if (!t) return null;
          const current = i === queueIndex;
          return (
            <li key={`${id}-${i}`} className={cn('flex items-center gap-2 rounded-lg p-1', current ? 'bg-amber-soft' : 'hover:bg-elevated')}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => void open(id, { autoplay: true, queue })} aria-current={current ? 'true' : undefined}>
                <TrackCover track={t} className="h-9 w-9" rounded="rounded-md" label={false} />
                <span className="min-w-0">
                  <span className={cn('block truncate text-sm font-semibold', current && 'text-amber')}>{t.title}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {t.bpm} BPM · {formatTime(t.durationSec)}
                  </span>
                </span>
              </button>
              {!current && (
                <IconButton size="sm" label={`Remove ${t.title} from queue`} onClick={() => removeFromQueue(i)}>
                  <X className="h-4 w-4" />
                </IconButton>
              )}
            </li>
          );
        })}
      </ol>
      <Link to="/backing-tracks" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg">
        <ListMusic className="h-3.5 w-3.5" /> Add more from the library
      </Link>
    </div>
  );
}
