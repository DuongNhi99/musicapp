import { audioEngine } from './AudioEngine';
import { LookaheadScheduler } from './LookaheadScheduler';

export interface NoteEvent {
  /** seconds since recording start */
  t: number;
  type: 'on' | 'off';
  midi: number;
  velocity?: number;
}

export interface Recording {
  events: NoteEvent[];
  duration: number;
}

/**
 * Records note-on/off events with audio-clock timestamps and plays them back
 * through any target using the lookahead scheduler (so stop is immediate and
 * playback timing is sample-accurate).
 */
export class NoteRecorder {
  private startTime = 0;
  private events: NoteEvent[] = [];
  private _recording = false;
  private scheduler?: LookaheadScheduler;
  private playTimeout?: number;

  get isRecording() {
    return this._recording;
  }

  start() {
    this.events = [];
    this.startTime = audioEngine.now();
    this._recording = true;
  }

  /** `time` is the audio-clock time of the event (default: now) — pass it for rolled chords scheduled ahead. */
  capture(type: 'on' | 'off', midi: number, velocity?: number, time = audioEngine.now()) {
    if (!this._recording) return;
    this.events.push({ t: time - this.startTime, type, midi, velocity });
  }

  stop(): Recording {
    this._recording = false;
    const duration = audioEngine.now() - this.startTime;
    // close any hanging notes
    const open = new Set<number>();
    for (const e of this.events) e.type === 'on' ? open.add(e.midi) : open.delete(e.midi);
    open.forEach((m) => this.events.push({ t: duration, type: 'off', midi: m }));
    return { events: [...this.events], duration };
  }

  /**
   * Play a recording. `target` receives scheduled note events with absolute
   * audio-clock times; `onEnd` fires when playback completes.
   */
  play(
    rec: Recording,
    target: { noteOn(midi: number, vel: number, time: number): void; noteOff(midi: number, time: number): void },
    onEnd?: () => void,
    onVisual?: (e: NoteEvent) => void,
  ) {
    this.stopPlayback();
    const t0 = audioEngine.now() + 0.08;
    let idx = 0;
    const events = [...rec.events].sort((a, b) => a.t - b.t);
    this.scheduler = new LookaheadScheduler((_from, to) => {
      while (idx < events.length && t0 + events[idx].t < to) {
        const e = events[idx++];
        const at = t0 + e.t;
        if (e.type === 'on') target.noteOn(e.midi, e.velocity ?? 0.8, at);
        else target.noteOff(e.midi, at);
        if (onVisual) audioEngine.drawAt(at, () => onVisual(e));
      }
      if (idx >= events.length) this.scheduler?.stop();
    });
    this.scheduler.start(t0);
    this.playTimeout = window.setTimeout(() => onEnd?.(), (rec.duration + 0.15) * 1000);
  }

  stopPlayback() {
    this.scheduler?.stop();
    this.scheduler = undefined;
    if (this.playTimeout) window.clearTimeout(this.playTimeout);
  }
}
