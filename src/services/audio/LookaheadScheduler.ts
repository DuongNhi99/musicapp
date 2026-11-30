import { audioEngine } from './AudioEngine';

/**
 * "Tale of two clocks" scheduler: a coarse timer wakes up every ~25 ms and
 * asks the owner to schedule every event that falls in the next `lookahead`
 * seconds of the *audio clock*. Musical timing therefore comes from the
 * AudioContext, never from the timer itself.
 *
 * The timer runs inside a Web Worker so background-tab timer throttling does
 * not starve playback (main-thread timers are clamped to 1 s when hidden).
 */
export class LookaheadScheduler {
  private worker?: Worker;
  private fallbackTimer?: number;
  private scheduledUntil = 0;
  private running = false;

  constructor(
    /** Called with [from, to) window in audio-clock seconds. */
    private readonly onWindow: (from: number, to: number) => void,
    private readonly lookahead = 0.12,
    private readonly intervalMs = 25,
  ) {}

  get isRunning() {
    return this.running;
  }

  /** Start scheduling from `startTime` (audio clock). */
  start(startTime = audioEngine.now()) {
    this.stop();
    this.running = true;
    this.scheduledUntil = startTime;
    this.tick();
    const worker = createTickWorker();
    if (worker) {
      this.worker = worker;
      worker.onmessage = () => this.tick();
      worker.postMessage({ interval: this.intervalMs });
    } else {
      this.fallbackTimer = window.setInterval(() => this.tick(), this.intervalMs);
    }
  }

  stop() {
    this.running = false;
    if (this.worker) {
      this.worker.postMessage({ stop: true });
      this.worker.terminate();
      this.worker = undefined;
    }
    if (this.fallbackTimer) window.clearInterval(this.fallbackTimer);
    this.fallbackTimer = undefined;
  }

  private tick() {
    if (!this.running) return;
    const now = audioEngine.now();
    const until = now + this.lookahead;
    if (until <= this.scheduledUntil) return;
    const from = Math.max(this.scheduledUntil, now);
    this.scheduledUntil = until;
    try {
      this.onWindow(from, until);
    } catch (e) {
      console.error('[scheduler]', e);
    }
  }
}

let workerUrl: string | undefined;
function createTickWorker(): Worker | undefined {
  try {
    if (!workerUrl) {
      const src = `let t=null;onmessage=e=>{if(e.data.stop){clearInterval(t);t=null;return;}clearInterval(t);t=setInterval(()=>postMessage(0),e.data.interval);};`;
      workerUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    }
    return new Worker(workerUrl);
  } catch {
    return undefined;
  }
}
