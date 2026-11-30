import { audioEngine } from '@/services/audio/AudioEngine';

const CAL_KEY = 'musora-tap-latency-ms';

export function getTapCalibrationMs(): number {
  const v = Number(localStorage.getItem(CAL_KEY));
  return Number.isFinite(v) ? v : 0;
}

export function setTapCalibrationMs(ms: number) {
  localStorage.setItem(CAL_KEY, String(Math.round(ms)));
}

/**
 * Convert an input event timestamp (performance clock) to the audio-clock time
 * of the sound the user was *hearing* at that moment. Uses
 * AudioContext.getOutputTimestamp() when available, which accounts for output
 * latency; otherwise falls back to currentTime − reported latency. A per-device
 * calibration offset (from the tap-along calibration) is subtracted.
 */
export function eventToHeardAudioTime(eventTimeStamp: number): number {
  const ctx = audioEngine.rawContext as AudioContext;
  let t: number;
  const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
  if (ts && ts.contextTime !== undefined && ts.performanceTime) {
    t = ts.contextTime + (eventTimeStamp - ts.performanceTime) / 1000;
  } else {
    t = ctx.currentTime - (performance.now() - eventTimeStamp) / 1000 - audioEngine.outputLatency;
  }
  return t - getTapCalibrationMs() / 1000;
}
