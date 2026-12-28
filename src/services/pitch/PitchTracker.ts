import { PitchDetector } from 'pitchy';
import { audioEngine } from '@/services/audio/AudioEngine';
import { freqToMidi } from '@/utils/music/notes';
import { tr } from '@/i18n';

export type MicErrorKind = 'denied' | 'no-device' | 'in-use' | 'insecure' | 'unsupported' | 'unknown';

export class MicError extends Error {
  constructor(
    public kind: MicErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export interface PitchReading {
  /** smoothed frequency in Hz, or null when silent / unclear */
  freq: number | null;
  /** raw clarity 0..1 from the McLeod pitch method */
  clarity: number;
  /** input level (RMS, 0..1) */
  level: number;
}

/**
 * Microphone pitch tracker (McLeod Pitch Method via `pitchy`).
 *
 * Stability measures:
 *  - noise gate on RMS level (sensitivity) and clarity threshold
 *  - median filter over recent frames to reject octave glitches
 *  - exponential smoothing in the log-frequency (cents) domain
 */
export class PitchTracker {
  private stream?: MediaStream;
  private source?: MediaStreamAudioSourceNode;
  private analyser?: AnalyserNode;
  private highpass?: BiquadFilterNode;
  private detector?: PitchDetector<Float32Array<ArrayBuffer>>;
  private buffer?: Float32Array<ArrayBuffer>;
  private raf = 0;
  private history: number[] = [];
  private smoothedMidi: number | null = null;
  private silentFrames = 0;

  /** 0..1, higher = picks up quieter input */
  sensitivity = 0.6;
  minClarity = 0.88;

  constructor(private onReading: (r: PitchReading) => void) {}

  get running() {
    return !!this.stream;
  }

  async start() {
    if (!window.isSecureContext) throw new MicError('insecure', tr('Microphone access needs a secure (HTTPS) connection.'));
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError('unsupported', tr('This browser cannot access the microphone.'));
    await audioEngine.start();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') throw new MicError('denied', tr('Microphone permission was denied.'));
      if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new MicError('no-device', tr('No microphone was found.'));
      if (name === 'NotReadableError' || name === 'AbortError') throw new MicError('in-use', tr('The microphone is in use by another app or unavailable.'));
      throw new MicError('unknown', (e as Error)?.message || tr('Could not start the microphone.'));
    }
    const ctx = audioEngine.rawContext as AudioContext;
    this.stream = stream;
    this.source = ctx.createMediaStreamSource(stream);
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = 25;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 4096; // ~93 ms at 44.1 kHz: resolves low B0/E1 bass strings
    this.source.connect(this.highpass);
    this.highpass.connect(this.analyser);
    // NOTE: analyser is not connected to the destination — no feedback.
    this.buffer = new Float32Array(this.analyser.fftSize);
    this.detector = PitchDetector.forFloat32Array(this.analyser.fftSize);
    this.detector.minVolumeDecibels = -70;
    this.history = [];
    this.smoothedMidi = null;
    this.loop();
  }

  private loop = () => {
    if (!this.analyser || !this.buffer || !this.detector) return;
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (let i = 0; i < this.buffer.length; i++) sum += this.buffer[i] * this.buffer[i];
    const level = Math.sqrt(sum / this.buffer.length);
    const gate = 0.02 * Math.pow(1 - this.sensitivity, 2) + 0.0015;
    const [pitch, clarity] = this.detector.findPitch(this.buffer, this.analyser.context.sampleRate);
    let freq: number | null = null;
    if (level > gate && clarity >= this.minClarity && pitch > 25 && pitch < 2000) {
      this.silentFrames = 0;
      const midi = freqToMidi(pitch);
      this.history.push(midi);
      if (this.history.length > 7) this.history.shift();
      const sorted = [...this.history].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      // jump detection: a new note resets smoothing for responsiveness
      if (this.smoothedMidi === null || Math.abs(median - this.smoothedMidi) > 0.7) this.smoothedMidi = median;
      else this.smoothedMidi += (median - this.smoothedMidi) * 0.25;
      freq = 440 * Math.pow(2, (this.smoothedMidi - 69) / 12);
    } else {
      this.silentFrames++;
      if (this.silentFrames > 12) {
        this.history = [];
        this.smoothedMidi = null;
      } else if (this.smoothedMidi !== null) {
        // short dropouts: hold the last value (hysteresis)
        freq = 440 * Math.pow(2, (this.smoothedMidi - 69) / 12);
      }
    }
    this.onReading({ freq, clarity, level });
    this.raf = requestAnimationFrame(this.loop);
  };

  stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    try {
      this.source?.disconnect();
      this.highpass?.disconnect();
      this.analyser?.disconnect();
    } catch {
      /* ignore */
    }
    this.stream = undefined;
    this.source = undefined;
    this.analyser = undefined;
    this.highpass = undefined;
  }
}
