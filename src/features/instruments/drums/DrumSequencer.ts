import { audioEngine } from '@/services/audio/AudioEngine';
import { LookaheadScheduler } from '@/services/audio/LookaheadScheduler';
import type { DrumKit, DrumVoiceId } from '@/services/audio/instruments/DrumKit';

export interface SeqPattern {
  steps: 4 | 8 | 16;
  /** velocities per voice per step (0 = off) */
  grid: Partial<Record<DrumVoiceId, number[]>>;
  /** micro-timing per voice per step, fraction of a step (-0.5..0.5) */
  offsets: Partial<Record<DrumVoiceId, number[]>>;
}

export interface SeqState {
  bpm: number;
  swing: number; // 0..0.6
}

/**
 * One-bar drum step sequencer driven by the audio clock. Pattern and tempo
 * can change while running; changes apply from the next scheduled step.
 */
export class DrumSequencer {
  private scheduler?: LookaheadScheduler;
  private step = 0;
  private stepTime = 0;
  /** audio time of step 0 of the current bar (for live recording) */
  private barStart = 0;
  pattern: SeqPattern;
  state: SeqState;

  constructor(
    private kit: DrumKit,
    pattern: SeqPattern,
    state: SeqState,
    private onStep: (step: number) => void,
  ) {
    this.pattern = pattern;
    this.state = state;
  }

  get isRunning() {
    return !!this.scheduler?.isRunning;
  }

  /** seconds per step: 4 steps = quarter notes, 8 = eighths, 16 = sixteenths */
  stepDuration() {
    return 60 / this.state.bpm / (this.pattern.steps / 4);
  }

  start() {
    this.stop();
    this.step = 0;
    this.stepTime = audioEngine.now() + 0.08;
    this.barStart = this.stepTime;
    this.scheduler = new LookaheadScheduler((_f, to) => {
      while (this.stepTime < to) {
        this.scheduleStep(this.step, this.stepTime);
        const s = this.step;
        audioEngine.drawAt(this.stepTime, () => this.onStep(s));
        this.stepTime += this.stepDuration();
        this.step = (this.step + 1) % this.pattern.steps;
        if (this.step === 0) this.barStart = this.stepTime;
      }
    });
    this.scheduler.start();
  }

  private scheduleStep(step: number, t: number) {
    const dur = this.stepDuration();
    // swing delays every odd step (off-beats) for 8/16-step grids
    const swingShift = this.pattern.steps >= 8 && step % 2 === 1 ? this.state.swing * dur * 0.5 : 0;
    (Object.keys(this.pattern.grid) as DrumVoiceId[]).forEach((voice) => {
      const vel = this.pattern.grid[voice]?.[step] ?? 0;
      if (!vel) return;
      const off = (this.pattern.offsets[voice]?.[step] ?? 0) * dur;
      this.kit.trigger(voice, vel, Math.max(audioEngine.now(), t + swingShift + off));
    });
    audioEngine.markActivity('drums');
  }

  /**
   * Map a live hit (audio time) to the nearest step and its offset, for
   * recording. Returns null if not running.
   */
  locate(time: number): { step: number; offset: number } | null {
    if (!this.isRunning) return null;
    const dur = this.stepDuration();
    const barLen = dur * this.pattern.steps;
    let rel = (time - this.barStart) % barLen;
    if (rel < 0) rel += barLen;
    const exact = rel / dur;
    const step = Math.round(exact) % this.pattern.steps;
    let offset = exact - Math.round(exact);
    offset = Math.max(-0.5, Math.min(0.5, offset));
    return { step, offset };
  }

  stop() {
    this.scheduler?.stop();
    this.scheduler = undefined;
  }
}
