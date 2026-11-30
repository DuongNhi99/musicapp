import * as Tone from 'tone';
import { audioEngine } from '@/services/audio/AudioEngine';
import { ClickVoice, type ClickLevel } from '@/services/audio/ClickVoice';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import { practiceTracker } from '@/services/practice/practiceTracker';
import { loadTrackAudio, type LoadedStem, type LoadedTrack } from './audioLoader';
import { beatSec, splitAtWraps, wrapPointsIn, wrapRaw, type LoopRegion } from './timing';
import type { BackingTrack } from './types';

/**
 * Backing-track playback engine.
 *
 * ── Persistence ─────────────────────────────────────────────────────────────
 * A single instance (`backingTrackService`) lives for the whole app session.
 * Its nodes are NOT registered with `audioEngine.register`, so the route-change
 * `audioEngine.stopAll()` in AppLayout does not silence it: playback
 * intentionally continues across routes (the global MiniPlayer controls it) and
 * only stops on an explicit stop/close.
 *
 * ── Graph ───────────────────────────────────────────────────────────────────
 *   source (per stem, per play "session") → declick gain → stemGain (vol/mute/solo)
 *     → busGain (master volume / mute) → fadeGain (fade in/out) → audioEngine.master
 *
 * ── Sync ────────────────────────────────────────────────────────────────────
 * Every stem gets its own source node and all of them are started with the
 * same `when` on the AudioContext clock, so stems are sample-aligned. The
 * position is computed from the audio clock: pos = anchorPos + (now − anchorTime) × rate,
 * wrapped at loop boundaries exactly like native `loop/loopStart/loopEnd`.
 *
 * ── Speed / transpose ───────────────────────────────────────────────────────
 * 100 % speed and 0 semitones → clean path: native AudioBufferSourceNode.
 * Otherwise → granular path (Tone.GrainPlayer): playbackRate changes tempo
 * while `detune` independently sets pitch. Granular time-stretching is audibly
 * lower quality (slight phasing / smeared drum transients), which the UI states.
 *
 * ── Codec delay ─────────────────────────────────────────────────────────────
 * Decoded MP3 buffers may start with encoder/decoder delay. `LoadedTrack.delaySec`
 * is measured at load time; buffer time = track time + delaySec everywhere, and
 * the whole-track loop is [delay, delay + durationSec] so padding is never heard.
 */

export type LoopMode = 'off' | 'track' | 'ab';
export type EngineState = 'idle' | 'loading' | 'ready' | 'counting-in' | 'playing' | 'paused' | 'error';
export type PlaybackPath = 'clean' | 'granular';

export interface StemMix {
  volume: number;
  muted: boolean;
  solo: boolean;
}

export interface MetronomeOptions {
  enabled: boolean;
  /** 0..1 */
  volume: number;
  /** accent the first beat of each bar */
  accent: boolean;
}

export interface ServiceListener {
  state?: (s: EngineState) => void;
  position?: (pos: number) => void;
  ended?: () => void;
  countIn?: (remaining: number) => void;
  loopWrap?: (count: number) => void;
  path?: (p: PlaybackPath) => void;
}

interface Voice {
  stop(at: number): void;
}

interface Session {
  token: number;
  anchorTime: number;
  anchorPos: number;
  rate: number;
  loop: LoopRegion | null;
  voices: Voice[];
  endTimer?: number;
  endScheduled: boolean;
  wraps: number;
}

interface PendingClick {
  time: number;
  level: ClickLevel;
  remaining: number;
}

const GRAIN_SIZE = 0.1;
const GRAIN_OVERLAP = 0.05;
const DECLICK = 0.012;
const FADE_IN_SEC = 2;
const FADE_OUT_SEC = 3;
const STOP_FADE_SEC = 1.2;
/** Common playback loudness (linear RMS of the mix) all tracks are matched to. */
const TARGET_RMS = 0.16;

const ctx = () => audioEngine.rawContext as BaseAudioContext;

export class BackingTrackService {
  private loaded: LoadedTrack | null = null;
  private stemGains = new Map<string, GainNode>();
  private stemMix = new Map<string, StemMix>();
  private busGain?: GainNode;
  private fadeGain?: GainNode;
  private session: Session | null = null;
  private tokenSeq = 0;
  private loadSeq = 0;
  private loadAbort?: AbortController;
  private _state: EngineState = 'idle';
  private pausedPos = 0;
  private listeners = new Set<ServiceListener>();
  private scheduler = new LookaheadScheduler((from, to) => this.onWindow(from, to));
  private click?: ClickVoice;
  private pendingClicks: PendingClick[] = [];
  private lastActivityMark = 0;
  private lastPositionEmit = 0;

  // parameters
  private _speed = 1;
  private _transpose = 0;
  private _loopMode: LoopMode = 'off';
  private _ab: { a: number | null; b: number | null } = { a: null, b: null };
  private _volume = 0.9;
  private _muted = false;
  private _metronome: MetronomeOptions = { enabled: false, volume: 0.7, accent: true };
  private _countInBars = 0;
  private _fadeIn = false;
  private _fadeOut = false;
  /** Called at each loop boundary while playing; may return a new speed (tempo ramp). */
  loopBoundaryHook: ((count: number) => number | null) | null = null;

  /* ---------------------------------------------------------------- */
  /* public getters                                                    */
  /* ---------------------------------------------------------------- */

  get state() {
    return this._state;
  }
  get track(): BackingTrack | null {
    return this.loaded?.track ?? null;
  }
  get loadedTrack(): LoadedTrack | null {
    return this.loaded;
  }
  get speed() {
    return this._speed;
  }
  get transpose() {
    return this._transpose;
  }
  get path(): PlaybackPath {
    return this._speed !== 1 || this._transpose !== 0 ? 'granular' : 'clean';
  }
  get isPlaying() {
    return this._state === 'playing' || this._state === 'counting-in';
  }
  get duration() {
    return this.loaded?.track.durationSec ?? 0;
  }

  subscribe(l: ServiceListener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** Track position (seconds, 100 % speed timeline) at audio-clock time `t`. */
  getPosition(t = audioEngine.now()): number {
    const s = this.session;
    if (!s || !this.isPlaying) return this.pausedPos;
    if (t <= s.anchorTime) return s.anchorPos;
    let raw = s.anchorPos + (t - s.anchorTime) * s.rate;
    if (!s.loop) raw = Math.min(raw, this.duration);
    return wrapRaw(raw, s.loop);
  }

  /** Position for visuals, compensated for output latency. */
  getDisplayPosition(): number {
    return this.getPosition(audioEngine.now() - Math.min(0.2, audioEngine.outputLatency));
  }

  /** The effective loop region in track time, or null. */
  getLoopRegion(): LoopRegion | null {
    const d = this.duration;
    if (!d) return null;
    if (this._loopMode === 'track') return { start: 0, end: d };
    if (this._loopMode === 'ab' && this._ab.a !== null && this._ab.b !== null && this._ab.b - this._ab.a > 0.05) return { start: this._ab.a, end: this._ab.b };
    return null;
  }

  /* ---------------------------------------------------------------- */
  /* loading                                                           */
  /* ---------------------------------------------------------------- */

  async load(track: BackingTrack): Promise<LoadedTrack> {
    this.hardStop();
    const seq = ++this.loadSeq;
    this.loadAbort?.abort();
    const abort = new AbortController();
    this.loadAbort = abort;
    this.setState('loading');
    try {
      const loaded = await loadTrackAudio(track, abort.signal);
      if (seq !== this.loadSeq) throw new DOMException('superseded', 'AbortError');
      this.teardownGraph();
      this.loaded = loaded;
      this.buildGraph(loaded.stems);
      this.pausedPos = 0;
      this._ab = { a: null, b: null };
      if (this._loopMode === 'ab') this._loopMode = 'off';
      this.setState('ready');
      this.emit('position', 0);
      return loaded;
    } catch (e) {
      if (seq === this.loadSeq && (e as Error)?.name !== 'AbortError') this.setState('error');
      throw e;
    }
  }

  /** Stop and release everything (used when the player is closed). */
  unload() {
    this.loadSeq++;
    this.loadAbort?.abort();
    this.hardStop();
    this.teardownGraph();
    this.loaded = null;
    this.pausedPos = 0;
    this._ab = { a: null, b: null };
    this.setState('idle');
  }

  /* ---------------------------------------------------------------- */
  /* transport                                                         */
  /* ---------------------------------------------------------------- */

  /** Start (from the paused position) with optional count-in. Call after audioEngine.start(). */
  play() {
    if (!this.loaded || this.isPlaying) return;
    const loop = this.getLoopRegion();
    let pos = this.pausedPos;
    if (pos >= this.duration - 0.01) pos = 0;
    if (loop && (pos >= loop.end || pos < loop.start - 0.001) && this._loopMode === 'ab') pos = loop.start;
    const now = audioEngine.now();
    const lead = 0.08;
    let startTime = now + lead;
    this.pendingClicks = [];
    if (this._countInBars > 0 && this.loaded) {
      const tr = this.loaded.track;
      const beat = beatSec(tr);
      const bpb = tr.timeSignature[0];
      const beatReal = beat / this._speed;
      const n = Math.ceil((pos - tr.downbeatOffsetSec) / beat - 1e-6);
      const gFirst = tr.downbeatOffsetSec + n * beat;
      const clicks = this._countInBars * bpb;
      const t0 = now + lead;
      for (let k = 0; k < clicks; k++) {
        const gridN = n - clicks + k;
        const accent = ((gridN % bpb) + bpb) % bpb === 0;
        this.pendingClicks.push({ time: t0 + k * beatReal, level: accent ? 'accent' : 'beat', remaining: clicks - k });
      }
      startTime = t0 + clicks * beatReal - (gFirst - pos) / this._speed;
      this.ensureClick();
    }
    this.startSession(startTime, pos, true);
    this.setState(this.pendingClicks.length ? 'counting-in' : 'playing');
    if (this.pendingClicks.length) {
      const token = this.session!.token;
      audioEngine.drawAt(startTime, () => {
        if (this.session?.token === token && this._state === 'counting-in') {
          this.setState('playing');
          this.emit('countIn', 0);
        }
      });
    }
    this.scheduler.start(now);
  }

  pause() {
    if (!this.isPlaying) return;
    const now = audioEngine.now();
    this.pausedPos = this.session && now < this.session.anchorTime ? this.session.anchorPos : this.getPosition(now);
    this.wrapOffset += this.session?.wraps ?? 0;
    this.hardStop();
    this.setState('paused');
    this.emit('position', this.pausedPos);
  }

  /** Explicit stop: back to the start (or loop A). Fades out when "fade out" is on. */
  stop() {
    if (!this.loaded) return;
    const wasPlaying = this._state === 'playing';
    if (wasPlaying && this._fadeOut && this.fadeGain && this.session) {
      const now = audioEngine.now();
      const g = this.fadeGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + STOP_FADE_SEC);
      const s = this.session;
      s.voices.forEach((v) => v.stop(now + STOP_FADE_SEC));
      window.clearTimeout(s.endTimer);
      this.session = null;
      this.scheduler.stop();
      this.pendingClicks = [];
      window.setTimeout(() => {
        if (!this.session && this.fadeGain) this.fadeGain.gain.setValueAtTime(1, audioEngine.now());
      }, STOP_FADE_SEC * 1000 + 60);
    } else this.hardStop();
    const loop = this.getLoopRegion();
    this.pausedPos = this._loopMode === 'ab' && loop ? loop.start : 0;
    this.setState('ready');
    this.emit('position', this.pausedPos);
    this.emit('countIn', 0);
  }

  seek(pos: number) {
    if (!this.loaded) return;
    const p = Math.max(0, Math.min(this.duration - 0.01, pos));
    if (this._state === 'playing') this.restart(p);
    else if (this._state === 'counting-in') {
      this.pause();
      this.pausedPos = p;
      this.emit('position', p);
    } else {
      this.pausedPos = p;
      this.emit('position', p);
    }
  }

  /* ---------------------------------------------------------------- */
  /* parameters                                                        */
  /* ---------------------------------------------------------------- */

  setSpeed(speed: number) {
    const s = Math.round(Math.max(0.5, Math.min(1.5, speed)) * 100) / 100;
    if (s === this._speed) return;
    const prevPath = this.path;
    this._speed = s;
    if (this.path !== prevPath) this.emit('path', this.path);
    if (this._state === 'playing') this.restart(this.getPosition());
    else if (this._state === 'counting-in') this.recount();
  }

  /** Parameters changed during a count-in: redo the count-in with the new settings. */
  private recount() {
    this.pause();
    this.play();
  }

  setTranspose(semitones: number) {
    const t = Math.max(-12, Math.min(12, Math.round(semitones)));
    if (t === this._transpose) return;
    const prevPath = this.path;
    this._transpose = t;
    if (this.path !== prevPath) this.emit('path', this.path);
    if (this._state === 'counting-in') return this.recount();
    if (this._state !== 'playing') return;
    if (prevPath === 'granular' && this.path === 'granular' && this.session) {
      // same path: retune the running grain players in place (no restart)
      this.session.voices.forEach((v) => (v as GrainVoice).setDetune?.(t * 100));
    } else this.restart(this.getPosition());
  }

  setLoopMode(mode: LoopMode) {
    if (mode === this._loopMode) return;
    this._loopMode = mode;
    this.onLoopChanged();
  }

  setAB(a: number | null, b: number | null) {
    let A = a;
    let B = b;
    if (A !== null && B !== null && B < A) [A, B] = [B, A];
    this._ab = { a: A, b: B };
    this.onLoopChanged();
  }

  get ab() {
    return { ...this._ab };
  }
  get loopMode() {
    return this._loopMode;
  }

  setVolume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    this.applyBus();
  }
  setMuted(m: boolean) {
    this._muted = m;
    this.applyBus();
  }

  setStemMix(id: string, mix: Partial<StemMix>) {
    const cur = this.stemMix.get(id) ?? { volume: 1, muted: false, solo: false };
    this.stemMix.set(id, { ...cur, ...mix });
    this.applyStems();
  }
  getStemMix(id: string): StemMix {
    return this.stemMix.get(id) ?? { volume: 1, muted: false, solo: false };
  }

  setMetronome(opts: Partial<MetronomeOptions>) {
    this._metronome = { ...this._metronome, ...opts };
    if (this._metronome.enabled) this.ensureClick();
    this.click?.setVolume(this._metronome.volume <= 0.001 ? -60 : 20 * Math.log10(this._metronome.volume) - 2);
  }

  setCountIn(bars: number) {
    this._countInBars = Math.max(0, Math.min(2, Math.round(bars)));
  }

  setFades(fadeIn: boolean, fadeOut: boolean) {
    this._fadeIn = fadeIn;
    this._fadeOut = fadeOut;
    if (this.session && this._state === 'playing') this.applyEndFade(this.session);
  }

  /* ---------------------------------------------------------------- */
  /* internals: graph                                                  */
  /* ---------------------------------------------------------------- */

  private buildGraph(stems: LoadedStem[]) {
    const c = ctx();
    this.fadeGain = c.createGain();
    this.busGain = c.createGain();
    this.busGain.connect(this.fadeGain);
    Tone.connect(this.fadeGain, audioEngine.master);
    // every track starts with a neutral mixer (stem ids such as "drums" repeat across tracks)
    this.stemMix.clear();
    for (const s of stems) {
      const g = c.createGain();
      g.connect(this.busGain);
      this.stemGains.set(s.id, g);
      this.stemMix.set(s.id, { volume: 1, muted: false, solo: false });
    }
    this.applyBus();
    this.applyStems();
  }

  private teardownGraph() {
    const nodes = [...this.stemGains.values(), this.busGain, this.fadeGain];
    this.stemGains.clear();
    this.busGain = undefined;
    this.fadeGain = undefined;
    // disconnect after any declick ramps have finished
    window.setTimeout(() => nodes.forEach((n) => n?.disconnect()), 1500);
  }

  private applyBus() {
    if (!this.busGain) return;
    const g = this._muted ? 0 : this._volume * this.levelMatch();
    this.busGain.gain.setTargetAtTime(g, audioEngine.now(), 0.015);
  }

  /**
   * Loudness matching between tracks: scale to a common RMS (from metadata),
   * capped at +6 dB. Peaks above full scale are caught by the engine's limiter.
   */
  private levelMatch(): number {
    const rms = this.loaded?.track.loudness?.rms;
    if (!rms) return 1;
    return Math.max(0.5, Math.min(2, TARGET_RMS / rms));
  }

  private applyStems() {
    const anySolo = [...this.stemGains.keys()].some((id) => this.stemMix.get(id)?.solo);
    for (const [id, node] of this.stemGains) {
      const m = this.stemMix.get(id) ?? { volume: 1, muted: false, solo: false };
      const on = anySolo ? m.solo : !m.muted;
      node.gain.setTargetAtTime(on ? m.volume : 0, audioEngine.now(), 0.015);
    }
  }

  private ensureClick() {
    if (!this.click) {
      this.click = new ClickVoice('woodblock');
      this.setMetronome({});
    }
  }

  /* ---------------------------------------------------------------- */
  /* internals: sessions                                               */
  /* ---------------------------------------------------------------- */

  private onLoopChanged() {
    if (this._state === 'counting-in') {
      this.recount();
      return;
    }
    if (this._state === 'playing') {
      const loop = this.getLoopRegion();
      let p = this.getPosition();
      if (loop && this._loopMode === 'ab' && (p < loop.start || p >= loop.end)) p = loop.start;
      this.restart(p);
    } else if (this._loopMode === 'ab') {
      const loop = this.getLoopRegion();
      if (loop && (this.pausedPos < loop.start || this.pausedPos >= loop.end)) {
        this.pausedPos = loop.start;
        this.emit('position', this.pausedPos);
      }
    }
  }

  /** Seamless restart at a new position (seek / parameter change while playing). */
  private restart(pos: number, at?: number) {
    const when = at ?? audioEngine.now() + 0.03;
    const old = this.session;
    if (old) {
      this.wrapOffset += old.wraps;
      old.voices.forEach((v) => v.stop(when));
      window.clearTimeout(old.endTimer);
    }
    this.session = null;
    this.startSession(when, pos, false);
    this.emit('position', pos);
  }

  private startSession(when: number, pos: number, fromStop: boolean) {
    const loaded = this.loaded;
    if (!loaded) return;
    const loop = this.getLoopRegion();
    const rate = this.path === 'granular' ? this._speed : 1;
    const session: Session = { token: ++this.tokenSeq, anchorTime: when, anchorPos: pos, rate, loop, voices: [], endScheduled: false, wraps: 0 };
    const d = loaded.delaySec;
    for (const stem of loaded.stems) {
      const dest = this.stemGains.get(stem.id);
      if (!dest) continue;
      const voice = this.path === 'granular' ? new GrainVoice(stem.buffer, dest, when, pos, d, loop, this.duration, rate, this._transpose * 100) : new CleanVoice(stem.buffer, dest, when, pos, d, loop, this.duration);
      session.voices.push(voice);
    }
    this.session = session;
    this.applyStartFade(session, fromStop);
    this.applyEndFade(session);
  }

  private applyStartFade(s: Session, fromStop: boolean) {
    const g = this.fadeGain?.gain;
    if (!g) return;
    g.cancelScheduledValues(s.anchorTime - 0.01);
    if (fromStop && this._fadeIn) {
      g.setValueAtTime(0, s.anchorTime);
      g.linearRampToValueAtTime(1, s.anchorTime + FADE_IN_SEC);
    } else g.setValueAtTime(1, s.anchorTime);
  }

  /** Fade-out before the natural end of the track (not looping). */
  private applyEndFade(s: Session) {
    const g = this.fadeGain?.gain;
    if (!g || s.loop || !this._fadeOut) return;
    const end = s.anchorTime + (this.duration - s.anchorPos) / s.rate;
    const start = Math.max(audioEngine.now() + 0.01, s.anchorTime + 0.05, end - FADE_OUT_SEC);
    if (start >= end) return;
    g.setValueAtTime(1, start);
    g.linearRampToValueAtTime(0, end);
  }

  /** Stop sound immediately (with a short declick) and clear scheduling. */
  private hardStop() {
    this.scheduler.stop();
    this.pendingClicks = [];
    const s = this.session;
    this.session = null;
    if (s) {
      const now = audioEngine.now();
      s.voices.forEach((v) => v.stop(now + 0.005));
      window.clearTimeout(s.endTimer);
    }
    if (this.fadeGain) {
      // restore unity gain once the voices' declick has finished
      const now = audioEngine.now();
      this.fadeGain.gain.cancelScheduledValues(now);
      this.fadeGain.gain.setValueAtTime(this.fadeGain.gain.value, now);
      this.fadeGain.gain.setValueAtTime(1, now + 0.05);
    }
  }

  /* ---------------------------------------------------------------- */
  /* internals: lookahead window (metronome, loops, ramp, end)         */
  /* ---------------------------------------------------------------- */

  private onWindow(from: number, to: number) {
    // count-in clicks
    if (this.pendingClicks.length) {
      const due = this.pendingClicks.filter((c) => c.time < to);
      this.pendingClicks = this.pendingClicks.filter((c) => c.time >= to);
      const token = this.session?.token;
      for (const c of due) {
        this.click?.click(c.time, c.level);
        audioEngine.drawAt(c.time, () => {
          if (this.session?.token === token && this._state === 'counting-in') this.emit('countIn', c.remaining);
        });
      }
    }
    this.processMusic(from, to, 0);

    const nowMs = performance.now();
    if (this._state === 'playing' && nowMs - this.lastActivityMark > 2000) {
      this.lastActivityMark = nowMs;
      practiceTracker.markActivity();
    }
    if (nowMs - this.lastPositionEmit > 100) {
      this.lastPositionEmit = nowMs;
      this.emit('position', this.getPosition());
    }
  }

  private processMusic(from: number, to: number, depth: number) {
    const s = this.session;
    const loaded = this.loaded;
    if (!s || !loaded || depth > 4) return;
    const t0 = Math.max(from, s.anchorTime);
    if (to <= t0) return;
    const toRaw = (t: number) => s.anchorPos + (t - s.anchorTime) * s.rate;
    const toTime = (raw: number) => s.anchorTime + (raw - s.anchorPos) / s.rate;
    const raw0 = toRaw(t0);
    let raw1 = toRaw(to);

    // natural end (no loop)
    if (!s.loop && raw1 >= this.duration) {
      raw1 = this.duration;
      if (!s.endScheduled) {
        s.endScheduled = true;
        const endTime = toTime(this.duration);
        const token = s.token;
        s.endTimer = window.setTimeout(() => this.handleEnded(token), Math.max(0, (endTime - audioEngine.now()) * 1000));
      }
    }

    // loop boundaries: count them, and let the tempo-ramp hook change speed exactly at the jump
    for (const w of wrapPointsIn(raw0, raw1, s.loop)) {
      if (w.count <= s.wraps) continue;
      s.wraps = w.count;
      const at = toTime(w.raw);
      const total = this.wrapOffset + w.count;
      audioEngine.drawAt(at, () => {
        if (this.isPlaying) this.emit('loopWrap', total);
      });
      const newSpeed = this.loopBoundaryHook?.(total) ?? null;
      if (newSpeed !== null && s.loop && Math.abs(newSpeed - this._speed) > 0.001) {
        // clicks up to the boundary belong to the old tempo
        this.scheduleClicks(s, raw0, w.raw);
        const prevPath = this.path;
        this._speed = Math.round(Math.max(0.5, Math.min(1.5, newSpeed)) * 100) / 100;
        if (this.path !== prevPath) this.emit('path', this.path);
        // new session starts sample-exactly at the loop jump, from loop start, at the new rate
        this.restart(s.loop.start, at);
        this.processMusic(at, to, depth + 1);
        return;
      }
    }
    this.scheduleClicks(s, raw0, raw1);
  }

  /** Loops completed in earlier sessions (restarts, pauses), so loop counts keep increasing. */
  private wrapOffset = 0;

  /** Total loop count reported to listeners. */
  get loopCount() {
    return this.wrapOffset + (this.session?.wraps ?? 0);
  }

  private scheduleClicks(s: Session, raw0: number, raw1: number) {
    const loaded = this.loaded;
    if (!loaded || !this._metronome.enabled || !this.click) return;
    const tr = loaded.track;
    const beat = beatSec(tr);
    const bpb = tr.timeSignature[0];
    for (const seg of splitAtWraps(raw0, raw1, s.loop)) {
      const tStart = seg.trackStart;
      const tEnd = seg.trackStart + (seg.rawEnd - seg.rawStart);
      let n = Math.ceil((tStart - tr.downbeatOffsetSec) / beat - 1e-7);
      for (; ; n++) {
        const g = tr.downbeatOffsetSec + n * beat;
        if (g >= tEnd - 1e-7) break;
        if (g < 0) continue;
        const raw = seg.rawStart + (g - tStart);
        const time = s.anchorTime + (raw - s.anchorPos) / s.rate;
        const level: ClickLevel = this._metronome.accent && ((n % bpb) + bpb) % bpb === 0 ? 'accent' : 'beat';
        this.click.click(time, level);
      }
    }
  }

  private handleEnded(token: number) {
    if (!this.session || this.session.token !== token) return;
    this.hardStop();
    this.pausedPos = 0;
    this.setState('ready');
    this.emit('position', 0);
    this.emit('ended');
  }

  /* ---------------------------------------------------------------- */

  private setState(s: EngineState) {
    if (s === 'ready' || s === 'idle' || s === 'loading') this.wrapOffset = 0;
    if (s === this._state) return;
    this._state = s;
    this.emit('state', s);
  }

  private emit<K extends keyof ServiceListener>(key: K, ...args: Parameters<NonNullable<ServiceListener[K]>>) {
    this.listeners.forEach((l) => {
      const fn = l[key] as ((...a: unknown[]) => void) | undefined;
      try {
        fn?.(...args);
      } catch (e) {
        console.error('[backing-track]', e);
      }
    });
  }
}

/* -------------------------------------------------------------------- */
/* voices                                                               */
/* -------------------------------------------------------------------- */

/** Native buffer source: sample-exact, used at 100 % speed with no transpose. */
class CleanVoice implements Voice {
  private src: AudioBufferSourceNode;
  private gain: GainNode;
  constructor(buffer: AudioBuffer, dest: AudioNode, when: number, pos: number, delay: number, loop: LoopRegion | null, duration: number) {
    const c = ctx();
    this.src = c.createBufferSource();
    this.src.buffer = buffer;
    this.gain = c.createGain();
    this.gain.gain.setValueAtTime(0, when);
    this.gain.gain.linearRampToValueAtTime(1, when + DECLICK * 0.5);
    this.src.connect(this.gain);
    this.gain.connect(dest);
    const offset = Math.max(0, pos + delay);
    if (loop) {
      this.src.loop = true;
      this.src.loopStart = Math.max(0, loop.start + delay);
      this.src.loopEnd = Math.min(buffer.duration, loop.end + delay);
      this.src.start(when, offset);
    } else {
      this.src.start(when, offset, Math.max(0.001, duration - pos));
    }
    this.src.onended = () => {
      this.src.disconnect();
      this.gain.disconnect();
    };
  }
  stop(at: number) {
    const t = Math.max(at, audioEngine.now());
    try {
      // setTargetAtTime continues from whatever the gain is at t (no jump → no click)
      this.gain.gain.cancelScheduledValues(t);
      this.gain.gain.setTargetAtTime(0, t, DECLICK / 4);
      this.src.stop(t + DECLICK * 2);
    } catch {
      /* already stopped */
    }
  }
}

/**
 * Granular voice (Tone.GrainPlayer): playbackRate = tempo, detune = pitch,
 * independently. Lower fidelity than the clean path — see service docs.
 */
class GrainVoice implements Voice {
  private player: Tone.GrainPlayer;
  private gain: GainNode;
  private disposed = false;
  constructor(buffer: AudioBuffer, dest: AudioNode, when: number, pos: number, delay: number, loop: LoopRegion | null, duration: number, rate: number, detuneCents: number) {
    const c = ctx();
    this.gain = c.createGain();
    this.gain.gain.setValueAtTime(0, when);
    this.gain.gain.linearRampToValueAtTime(1, when + DECLICK);
    this.gain.connect(dest);
    this.player = new Tone.GrainPlayer({
      url: new Tone.ToneAudioBuffer(buffer),
      grainSize: GRAIN_SIZE,
      overlap: GRAIN_OVERLAP,
      playbackRate: rate,
      detune: detuneCents,
      loop: !!loop,
    });
    if (loop) {
      this.player.loopStart = Math.max(0, loop.start + delay);
      this.player.loopEnd = Math.min(buffer.duration, loop.end + delay);
    }
    this.player.connect(this.gain);
    this.player.start(when, Math.max(0, pos + delay));
    if (!loop) this.player.stop(when + Math.max(0.01, duration - pos) / rate);
  }
  setDetune(cents: number) {
    this.player.detune = cents;
  }
  stop(at: number) {
    if (this.disposed) return;
    this.disposed = true;
    const t = Math.max(at, audioEngine.now());
    try {
      this.gain.gain.cancelScheduledValues(t);
      this.gain.gain.setTargetAtTime(0, t, DECLICK / 4);
      this.player.stop(t + DECLICK * 2);
    } catch {
      /* ignore */
    }
    window.setTimeout(
      () => {
        try {
          this.player.dispose();
        } catch {
          /* ignore */
        }
        this.gain.disconnect();
      },
      Math.max(0, (t - audioEngine.now()) * 1000) + 600,
    );
  }
}

export const backingTrackService = new BackingTrackService();
