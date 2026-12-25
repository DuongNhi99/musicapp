import { audioEngine } from '@/services/audio/AudioEngine';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import { ClickVoice } from '@/services/audio/ClickVoice';
import type { Instrument } from '@/services/audio/instruments/Instrument';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { ChallengeScorer, EMPTY_CHALLENGE, type ChallengeSummary } from './ChallengeScorer';
import { TempoMap, clickUnit, measureIndexAt } from '@/services/notation/timeline';
import type { PlaybackNote, PlaybackScore } from '@/services/notation/types';
import { buildWaitPoints, isUserNote, type WaitPoint } from './waitPoints';

export type PlayState = 'stopped' | 'countin' | 'playing' | 'waiting' | 'paused';

export interface PlaybackOptions {
  /** 0.25 … 1.25 */
  speed: number;
  /** quarter-note BPM replacing the score's opening tempo (tempo changes scale proportionally); null = original */
  tempoOverride: number | null;
  /** semitones applied to audio only */
  transpose: number;
  countInBars: 0 | 1 | 2;
  metronome: boolean;
  /** inclusive measure-index range */
  loop: { from: number; to: number } | null;
  /** tracks (`part:staff`) the user plays: muted in the audio and, in wait mode, the notes to wait for */
  userTracks: ReadonlySet<string>;
  /** sounding notes the user's instrument has; others in the user's part are played for them. null = all */
  playable: ReadonlySet<number> | null;
  waitForNotes: boolean;
  /** score the user's part in real time (no waiting) */
  challenge: boolean;
}

export interface WaitStats {
  /** wait points reached */
  prompts: number;
  /** wait points satisfied without any wrong note */
  cleanHits: number;
  wrongNotes: number;
}

export interface EngineStatus {
  state: PlayState;
  /** expected (transposed) MIDI notes while waiting, else null */
  waitingFor: number[] | null;
  /** expected notes already played in the current wait */
  waitHits: number[];
  stats: WaitStats;
  /** live Challenge-mode results */
  challenge: ChallengeSummary;
  /** set once when playback reaches the end of the score */
  endedAt: number | null;
}

export interface PositionSnapshot {
  beat: number;
  state: PlayState;
  /** remaining count-in clicks (0 when not counting in) */
  countInLeft: number;
}

interface Segment {
  /** audio-clock time at which `beat` is reached */
  time: number;
  beat: number;
  /** score-seconds per real second (speed × tempo override) */
  rate: number;
  frozen?: boolean;
}

const EPS = 1e-6;
const START_DELAY = 0.08;

export const DEFAULT_OPTIONS: PlaybackOptions = {
  speed: 1,
  tempoOverride: null,
  transpose: 0,
  countInBars: 0,
  metronome: false,
  loop: null,
  userTracks: new Set(),
  playable: null,
  waitForNotes: false,
  challenge: false,
};

/**
 * Score playback on the audio clock. Independent of React and of the notation
 * renderer: it consumes a PlaybackScore, schedules notes with the shared
 * LookaheadScheduler and exposes the musical position computed from
 * `audioEngine.now()` (UI polls it in requestAnimationFrame).
 */
export class SheetPlaybackEngine {
  readonly score: PlaybackScore;
  readonly tempo: TempoMap;
  private opts: PlaybackOptions = { ...DEFAULT_OPTIONS };
  private instrument: Instrument | null = null;
  private click?: ClickVoice;
  private scheduler: LookaheadScheduler;

  private segments: Segment[] = [];
  private countInClicks: { time: number; accent: boolean }[] = [];
  private schedBeat = 0;
  private noteIdx = 0;
  private clickIdx = 0;
  private restBeat = 0;
  private clicks: { beat: number; accent: boolean }[];
  private waitPoints: WaitPoint[] = [];
  private satisfiedWait = -1;
  private pendingWait: (WaitPoint & { time: number; hits: Set<number>; wrong: number }) | null = null;
  private endTime: number | null = null;
  private recentPresses: { midi: number; time: number }[] = [];
  private scorer = new ChallengeScorer();

  private _status: EngineStatus = { state: 'stopped', waitingFor: null, waitHits: [], stats: { prompts: 0, cleanHits: 0, wrongNotes: 0 }, challenge: EMPTY_CHALLENGE, endedAt: null };
  private listeners = new Set<() => void>();
  private disposed = false;

  constructor(score: PlaybackScore) {
    this.score = score;
    this.tempo = new TempoMap(score.tempos);
    this.scheduler = new LookaheadScheduler((from, to) => this.onWindow(from, to));
    this.clicks = [];
    for (const m of score.measures) {
      const unit = clickUnit(m.timeSig);
      for (let b = 0; b < m.lengthBeats - EPS; b += unit) this.clicks.push({ beat: m.startBeat + b, accent: b === 0 });
    }
    this.rebuildWaitPoints();
  }

  /* ---------------- public API ---------------- */

  get status(): EngineStatus {
    return this._status;
  }

  get options(): PlaybackOptions {
    return this.opts;
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  setInstrument(inst: Instrument | null) {
    this.instrument?.releaseAll();
    this.instrument = inst;
  }

  /** Effective playback-rate factor relative to the score's own tempo. */
  get rate(): number {
    const o = this.opts;
    const ratio = o.tempoOverride ? o.tempoOverride / this.tempo.initialBpm : 1;
    return Math.max(0.05, o.speed * ratio);
  }

  setOptions(patch: Partial<PlaybackOptions>) {
    const prevRate = this.rate;
    const prev = this.opts;
    this.opts = { ...this.opts, ...patch };
    if (patch.userTracks !== undefined || patch.waitForNotes !== undefined || patch.playable !== undefined || patch.transpose !== undefined) {
      this.rebuildWaitPoints();
      if (this._status.state === 'waiting') {
        if (this.opts.waitForNotes) this.refreshWait();
        else this.resumeFromWait();
      }
    }
    const live = this._status.state === 'playing' || this._status.state === 'countin';
    if (live && Math.abs(this.rate - prevRate) > EPS) this.reanchorRate();
    if (live && patch.loop !== undefined && this.opts.loop && (prev.loop?.from !== this.opts.loop.from || prev.loop?.to !== this.opts.loop.to)) {
      // jump into the new loop if the playhead is outside it
      const b = this.position().beat;
      const [ls, le] = this.loopBeats()!;
      if (b < ls - EPS || b >= le - EPS) this.seek(ls);
    }
  }

  position(now = audioEngine.now()): PositionSnapshot {
    const state = this._status.state;
    if (state === 'stopped' || state === 'paused' || !this.segments.length) return { beat: this.restBeat, state, countInLeft: 0 };
    let seg = this.segments[0];
    if (now < seg.time) {
      const left = this.countInClicks.filter((c) => c.time >= now - 0.01).length;
      return { beat: seg.beat, state: left > 0 ? 'countin' : state === 'countin' ? 'playing' : state, countInLeft: left };
    }
    for (let i = this.segments.length - 1; i >= 0; i--) {
      if (this.segments[i].time <= now) {
        seg = this.segments[i];
        // prune stale segments (keep the active one)
        if (i > 0) this.segments.splice(0, i);
        break;
      }
    }
    if (seg.frozen) return { beat: seg.beat, state, countInLeft: 0 };
    const beat = this.tempo.secToBeat(this.tempo.beatToSec(seg.beat) + (now - seg.time) * seg.rate);
    return { beat: Math.min(this.score.totalBeats, beat), state: state === 'countin' ? 'playing' : state, countInLeft: 0 };
  }

  async play() {
    if (this.disposed) return;
    const st = this._status.state;
    if (st === 'playing' || st === 'countin' || st === 'waiting') return;
    if (st === 'stopped' && this.opts.challenge) {
      // a Challenge run starts fresh from Stop; Pause→Play continues the same run
      this.scorer.reset();
      this._status = { ...this._status, challenge: EMPTY_CHALLENGE };
    }
    let from = this.restBeat;
    const loop = this.loopBeats();
    if (loop && (from < loop[0] - EPS || from >= loop[1] - EPS)) from = loop[0];
    if (from >= this.score.totalBeats - EPS) from = 0;
    this.startAt(from, true);
  }

  pause() {
    const st = this._status.state;
    if (st !== 'playing' && st !== 'countin' && st !== 'waiting') return;
    const pos = this.position();
    this.halt();
    // when paused during count-in, stay at the start beat
    this.restBeat = pos.beat;
    this.setStatus({ state: 'paused', waitingFor: null, waitHits: [] });
  }

  toggle() {
    const st = this._status.state;
    if (st === 'playing' || st === 'countin' || st === 'waiting') this.pause();
    else void this.play();
  }

  stop() {
    this.halt();
    const loop = this.loopBeats();
    this.restBeat = loop ? loop[0] : 0;
    this.satisfiedWait = -1;
    this.setStatus({ state: 'stopped', waitingFor: null, waitHits: [] });
  }

  /** Jump to a beat; keeps playing if playing. */
  seek(beat: number) {
    const b = Math.max(0, Math.min(this.score.totalBeats - EPS, beat));
    this.satisfiedWait = -1;
    const st = this._status.state;
    if (st === 'playing' || st === 'countin' || st === 'waiting') {
      this.halt();
      this.startAt(b, false);
    } else {
      this.restBeat = b;
      this.emit();
    }
  }

  seekMeasure(index: number) {
    const m = this.score.measures[Math.max(0, Math.min(this.score.measures.length - 1, index))];
    if (m) this.seek(m.startBeat);
  }

  /** Step by whole measures relative to the current position. */
  stepMeasure(delta: number) {
    const pos = this.position().beat;
    const mi = measureIndexAt(this.score.measures, pos);
    const m = this.score.measures[mi];
    // "back" from the middle of a measure goes to its start first
    if (delta < 0 && m && pos - m.startBeat > 0.5) this.seekMeasure(mi + delta + 1);
    else this.seekMeasure(mi + delta);
  }

  resetStats() {
    this.scorer.reset();
    this.setStatus({ stats: { prompts: 0, cleanHits: 0, wrongNotes: 0 }, challenge: EMPTY_CHALLENGE });
  }

  /** Live input from the on-screen / computer keyboard (already sounded by the caller). */
  userNoteOn(midi: number) {
    const now = audioEngine.now();
    if (this.opts.challenge && (this._status.state === 'playing' || this._status.state === 'countin')) {
      // the player reacts to what they *hear*, which reaches them outputLatency late
      this.scorer.press(midi, now - audioEngine.outputLatency);
      this.scorer.sweep(now);
      this.setStatus({ challenge: this.scorer.summary() });
    }
    this.recentPresses.push({ midi, time: now });
    if (this.recentPresses.length > 24) this.recentPresses.shift();
    const w = this.pendingWait;
    if (!w || now < w.time - 0.35) return;
    this.registerPress(midi);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.halt();
    this.click?.dispose();
    this.click = undefined;
    this.instrument = null;
    this.listeners.clear();
  }

  /* ---------------- internals ---------------- */

  private loopBeats(): [number, number] | null {
    const l = this.opts.loop;
    if (!l) return null;
    const a = this.score.measures[Math.max(0, Math.min(l.from, l.to))];
    const b = this.score.measures[Math.min(this.score.measures.length - 1, Math.max(l.from, l.to))];
    if (!a || !b) return null;
    const end = b.startBeat + b.lengthBeats;
    return end - a.startBeat > EPS ? [a.startBeat, end] : null;
  }

  private startAt(beat: number, withCountIn: boolean) {
    const now = audioEngine.now();
    const rate = this.rate;
    this.countInClicks = [];
    let start = now + START_DELAY;
    const bars = withCountIn ? this.opts.countInBars : 0;
    if (bars > 0) {
      const m = this.score.measures[measureIndexAt(this.score.measures, beat)];
      const sig = m?.timeSig ?? [4, 4];
      const unit = clickUnit(sig);
      const perBar = Math.max(1, Math.round((sig[0] * 4) / sig[1] / unit));
      const clickSec = (unit * 60) / this.tempo.bpmAt(beat) / rate;
      const n = perBar * bars;
      for (let i = 0; i < n; i++) this.countInClicks.push({ time: start + i * clickSec, accent: i % perBar === 0 });
      start += n * clickSec;
    }
    this.segments = [{ time: start, beat, rate }];
    this.endTime = null;
    this.pendingWait = null;
    this.schedBeat = beat;
    this.noteIdx = lowerBound(this.score.notes, beat);
    this.clickIdx = lowerBoundClicks(this.clicks, beat);
    this.setStatus({ state: bars > 0 ? 'countin' : 'playing', waitingFor: null, waitHits: [], endedAt: null });
    this.scheduler.start(now);
  }

  /** Stop scheduling and silence; does not change state. */
  private halt() {
    this.scorer.dropFuture(audioEngine.now());
    if (this.opts.challenge) this._status = { ...this._status, challenge: this.scorer.summary() };
    this.scheduler.stop();
    this.instrument?.releaseAll();
    this.segments = [];
    this.countInClicks = [];
    this.pendingWait = null;
    this.endTime = null;
  }

  private reanchorRate() {
    const seg = this.segments[this.segments.length - 1];
    if (!seg || seg.frozen) {
      if (seg) seg.rate = this.rate;
      return;
    }
    // new rate takes effect exactly where scheduling has reached → no glitches, no re-attacks
    const t = this.timeAt(seg, this.schedBeat);
    this.segments.push({ time: Math.max(t, audioEngine.now()), beat: this.schedBeat, rate: this.rate });
  }

  private timeAt(seg: Segment, beat: number) {
    return seg.time + (this.tempo.beatToSec(beat) - this.tempo.beatToSec(seg.beat)) / seg.rate;
  }

  private beatAt(seg: Segment, time: number) {
    return this.tempo.secToBeat(this.tempo.beatToSec(seg.beat) + (time - seg.time) * seg.rate);
  }

  private onWindow(from: number, to: number) {
    if (this.disposed) return;
    const now = audioEngine.now();
    if (this.endTime !== null && now >= this.endTime) {
      this.finish();
      return;
    }
    const st = this._status.state;
    if (st === 'countin' && this.segments[0] && now >= this.segments[0].time) this.setStatus({ state: 'playing' });
    if (st !== 'waiting') practiceTracker.markActivity();
    if (this.opts.challenge && this.scorer.sweep(now)) this.setStatus({ challenge: this.scorer.summary() });

    // count-in clicks
    if (this.countInClicks.length) {
      const click = this.getClick();
      for (const c of this.countInClicks) if (c.time >= from && c.time < to) click.click(c.time, c.accent ? 'accent' : 'beat');
    }

    let guard = 0;
    while (guard++ < 64) {
      const seg = this.segments[this.segments.length - 1];
      if (!seg || seg.frozen || this.endTime !== null) return;
      if (to <= seg.time) return; // still counting in
      const windowEnd = this.beatAt(seg, to);
      const loop = this.loopBeats();
      const total = this.score.totalBeats;

      if (loop && this.schedBeat >= loop[1] - EPS) {
        this.wrapLoop(seg, loop);
        continue;
      }

      let limit = windowEnd;
      let reason: 'window' | 'loop' | 'wait' | 'end' = 'window';
      if (total <= limit + EPS) {
        limit = total;
        reason = 'end';
      }
      if (loop && loop[1] <= limit + EPS) {
        limit = loop[1];
        reason = 'loop';
      }
      const wp = this.nextWaitPoint();
      // a wait point exactly at the loop/score end belongs to the next pass
      if (wp && (wp.beat < limit - EPS || (reason === 'window' && wp.beat <= limit + EPS))) {
        limit = Math.max(this.schedBeat, wp.beat);
        reason = 'wait';
      }

      this.scheduleRange(seg, this.schedBeat, limit, loop ? loop[1] : total);
      this.schedBeat = limit;

      switch (reason) {
        case 'window':
          return;
        case 'loop':
          this.wrapLoop(seg, loop!);
          continue;
        case 'wait':
          this.enterWait(seg, wp!);
          return;
        case 'end': {
          const t = this.timeAt(seg, total);
          this.endTime = t + 0.05;
          this.segments.push({ time: t, beat: total, rate: seg.rate, frozen: true });
          return;
        }
      }
    }
  }

  private wrapLoop(seg: Segment, loop: [number, number]) {
    const t = this.timeAt(seg, Math.max(this.schedBeat, loop[1]));
    const wrapTime = Math.max(t, audioEngine.now());
    this.segments.push({ time: wrapTime, beat: loop[0], rate: this.rate });
    this.schedBeat = loop[0];
    this.noteIdx = lowerBound(this.score.notes, loop[0]);
    this.clickIdx = lowerBoundClicks(this.clicks, loop[0]);
    this.satisfiedWait = -1;
  }

  private scheduleRange(seg: Segment, fromBeat: number, toBeat: number, hardEnd: number) {
    const notes = this.score.notes;
    const inst = this.instrument;
    const now = audioEngine.now();
    const tr = this.opts.transpose;
    while (this.noteIdx < notes.length && notes[this.noteIdx].startBeat < toBeat - EPS) {
      const n = notes[this.noteIdx++];
      if (n.startBeat < fromBeat - EPS) continue;
      if (isUserNote(n, this.opts)) {
        // the user's part is silent; in Challenge mode it becomes the timing targets
        const m = n.midi + tr;
        if (this.opts.challenge && m >= 0 && m <= 127) this.scorer.addTarget(m, Math.max(this.timeAt(seg, n.startBeat), now));
        continue;
      }
      if (!inst) continue;
      const t = this.timeAt(seg, n.startBeat);
      const endBeat = Math.min(n.startBeat + n.durationBeats, hardEnd);
      const dur = Math.max(0.05, this.timeAt(seg, endBeat) - t - 0.01);
      const midi = n.midi + tr;
      if (midi < 0 || midi > 127) continue;
      inst.playNote(midi, dur, Math.max(t, now), n.velocity);
    }
    if (this.opts.metronome) {
      const click = this.getClick();
      while (this.clickIdx < this.clicks.length && this.clicks[this.clickIdx].beat < toBeat - EPS) {
        const c = this.clicks[this.clickIdx++];
        if (c.beat < fromBeat - EPS) continue;
        click.click(Math.max(this.timeAt(seg, c.beat), now), c.accent ? 'accent' : 'beat');
      }
    } else {
      this.clickIdx = lowerBoundClicks(this.clicks, toBeat);
    }
  }

  private nextWaitPoint(): WaitPoint | undefined {
    if (!this.opts.waitForNotes || !this.waitPoints.length) return undefined;
    const from = this.schedBeat;
    for (const w of this.waitPoints) {
      if (w.beat < from - EPS) continue;
      if (Math.abs(w.beat - this.satisfiedWait) < EPS) continue;
      return w;
    }
    return undefined;
  }

  private enterWait(seg: Segment, wp: WaitPoint) {
    const time = Math.max(this.timeAt(seg, wp.beat), audioEngine.now());
    this.segments.push({ time, beat: wp.beat, rate: seg.rate, frozen: true });
    this.pendingWait = { ...wp, time, hits: new Set(), wrong: 0 };
    this.setStatus({
      state: 'waiting',
      waitingFor: wp.notes.map((m) => m + this.opts.transpose),
      waitHits: [],
      stats: { ...this._status.stats, prompts: this._status.stats.prompts + 1 },
    });
    // presses made just before the wait point count (players anticipate the beat)
    for (const p of this.recentPresses) if (p.time >= time - 0.3) this.registerPress(p.midi);
  }

  private registerPress(midi: number) {
    const w = this.pendingWait;
    if (!w) return;
    const expected = w.notes.map((m) => m + this.opts.transpose);
    if (expected.includes(midi)) w.hits.add(midi);
    else {
      w.wrong++;
      this.setStatus({ stats: { ...this._status.stats, wrongNotes: this._status.stats.wrongNotes + 1 } });
    }
    if (expected.every((m) => w.hits.has(m))) {
      if (w.wrong === 0) this.setStatus({ stats: { ...this._status.stats, cleanHits: this._status.stats.cleanHits + 1 } });
      this.resumeFromWait();
    } else {
      this.setStatus({ waitHits: [...w.hits] });
    }
  }

  /** The expected notes may have changed mid-wait (transposed, retuned, other track): never wait for something unplayable. */
  private refreshWait() {
    const w = this.pendingWait;
    if (!w) return;
    const wp = this.waitPoints.find((p) => Math.abs(p.beat - w.beat) < EPS);
    if (!wp) {
      this.resumeFromWait();
      return;
    }
    const expected = wp.notes.map((m) => m + this.opts.transpose);
    const current = this._status.waitingFor ?? [];
    if (expected.length === current.length && expected.every((m, i) => m === current[i])) return;
    this.pendingWait = { ...w, notes: wp.notes, hits: new Set() };
    this.setStatus({ waitingFor: expected, waitHits: [] });
  }

  private resumeFromWait() {
    const w = this.pendingWait;
    if (!w) return;
    this.pendingWait = null;
    this.satisfiedWait = w.beat;
    this.recentPresses = [];
    const now = audioEngine.now();
    this.segments = [{ time: now + 0.03, beat: w.beat, rate: this.rate }];
    this.schedBeat = w.beat;
    this.noteIdx = lowerBound(this.score.notes, w.beat);
    this.clickIdx = lowerBoundClicks(this.clicks, w.beat);
    this.setStatus({ state: 'playing', waitingFor: null, waitHits: [] });
    this.scheduler.start(now);
  }

  private finish() {
    this.halt();
    const loop = this.loopBeats();
    this.restBeat = loop ? loop[0] : 0;
    this.satisfiedWait = -1;
    this.setStatus({ state: 'stopped', waitingFor: null, waitHits: [], endedAt: Date.now() });
  }

  private rebuildWaitPoints() {
    this.waitPoints = buildWaitPoints(this.score.notes, this.opts);
  }

  private getClick(): ClickVoice {
    if (!this.click) this.click = new ClickVoice('woodblock');
    return this.click;
  }

  private setStatus(patch: Partial<EngineStatus>) {
    this._status = { ...this._status, ...patch };
    this.emit();
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }
}

function lowerBound(notes: PlaybackNote[], beat: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].startBeat < beat - EPS) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function lowerBoundClicks(clicks: { beat: number }[], beat: number): number {
  let lo = 0;
  let hi = clicks.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (clicks[mid].beat < beat - EPS) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
