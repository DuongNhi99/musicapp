import { audioEngine } from '@/services/audio/AudioEngine';
import { db, localDay, type ActivityKind } from '@/services/storage/db';

/**
 * Honest practice-time tracking.
 *
 * Time only counts while the user is *actually doing something musical*: notes
 * played, metronome/sequencer running, tuner hearing pitch, track playing, etc.
 * Each such event calls `markActivity`. Every 5 s we credit 5 s of practice if
 * there was activity within the last IDLE_GRACE seconds. Simply leaving a page
 * open does not accumulate practice time.
 */
const TICK = 5;
const IDLE_GRACE = 20;
const FLUSH_EVERY = 30;

type Listener = (liveSeconds: number) => void;

class PracticeTracker {
  private activity: ActivityKind | null = null;
  private lastActivity = 0;
  private sessionId?: number;
  private sessionStart = 0;
  private pending = 0;
  private sessionSeconds = 0;
  private sinceFlush = 0;
  private timer?: number;
  private listeners = new Set<Listener>();

  init() {
    if (this.timer) return;
    audioEngine.onActivity(() => this.markActivity());
    this.timer = window.setInterval(() => this.tick(), TICK * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.flush();
    });
    window.addEventListener('pagehide', () => void this.flush());
  }

  /** Set which activity the current screen represents (null = not a practice screen). */
  setActivity(kind: ActivityKind | null) {
    if (kind === this.activity) return;
    void this.flush();
    this.sessionId = undefined;
    this.sessionSeconds = 0;
    this.sessionStart = 0;
    this.activity = kind;
  }

  get currentActivity() {
    return this.activity;
  }

  /** Mark musical activity happening now (also triggered by every audio note). */
  markActivity() {
    this.lastActivity = performance.now();
  }

  onLive(cb: Listener) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private tick() {
    if (!this.activity) return;
    if (document.visibilityState === 'hidden' && this.activity !== 'backing-track' && this.activity !== 'metronome') return;
    if (performance.now() - this.lastActivity > IDLE_GRACE * 1000) return;
    if (!this.sessionStart || this.sessionSeconds === 0) this.sessionStart = Date.now();
    this.pending += TICK;
    this.sessionSeconds += TICK;
    this.sinceFlush += TICK;
    this.listeners.forEach((l) => l(this.pending));
    if (this.sinceFlush >= FLUSH_EVERY) void this.flush();
  }

  async flush() {
    if (!this.pending || !this.activity) return;
    // snapshot state synchronously so a concurrent activity switch can't mix sessions
    const add = this.pending;
    const activity = this.activity;
    const sessionId = this.sessionId;
    const startedAt = this.sessionStart || Date.now();
    this.pending = 0;
    this.sinceFlush = 0;
    const now = Date.now();
    try {
      if (sessionId !== undefined) {
        const s = await db.practiceSessions.get(sessionId);
        if (s && s.day === localDay(now)) {
          await db.practiceSessions.update(sessionId, { seconds: s.seconds + add, endedAt: now });
          return;
        }
      }
      const id = await db.practiceSessions.add({ startedAt, endedAt: now, day: localDay(now), seconds: add, activity });
      if (this.activity === activity && this.sessionId === sessionId) this.sessionId = id;
    } catch (e) {
      console.warn('[practice] could not save session', e);
    }
  }
}

export const practiceTracker = new PracticeTracker();
