import { audioEngine } from '@/services/audio/AudioEngine';
import { fetchTrackFile, TrackFileError } from './offlineCache';
import type { BackingTrack, StemRole } from './types';
import { tr } from '@/i18n';

/** Must match ONSET_WINDOW_SEC / ONSET_THRESHOLD in scripts/generate-backing-tracks.mjs. */
const ONSET_WINDOW_SEC = 0.4;
const ONSET_THRESHOLD = 0.3;
/** Plausible MP3 encoder+decoder delay range; outside it we fall back to 0. */
const MAX_DELAY_SEC = 0.15;

export interface LoadedStem {
  id: string;
  label: string;
  role: StemRole | 'mix';
  buffer: AudioBuffer;
}

export interface LoadedTrack {
  track: BackingTrack;
  stems: LoadedStem[];
  /**
   * Seconds of leading codec delay in the decoded buffers (track time t is at
   * buffer time t + delaySec). Measured from the reference file's first onset
   * against the exact onset recorded at generation time.
   */
  delaySec: number;
  /** true when playing isolated stems; false = full mix only */
  hasStems: boolean;
  /** min/max pairs (length = 2 × buckets) of the summed signal over the musical region */
  peaks: Float32Array;
}

/** First sample above 30 % of the max in the first 0.4 s (same algorithm as the generator). */
export function detectOnsetSec(buffer: AudioBuffer): number {
  const sr = buffer.sampleRate;
  const W = Math.min(buffer.length, Math.round(ONSET_WINDOW_SEC * sr));
  const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const mono = new Float32Array(W);
  for (const ch of chans) for (let i = 0; i < W; i++) mono[i] += ch[i] / chans.length;
  let mx = 0;
  for (let i = 0; i < W; i++) mx = Math.max(mx, Math.abs(mono[i]));
  const th = mx * ONSET_THRESHOLD;
  for (let i = 0; i < W; i++) if (Math.abs(mono[i]) >= th) return i / sr;
  return 0;
}

async function decode(data: ArrayBuffer): Promise<AudioBuffer> {
  try {
    return await audioEngine.rawContext.decodeAudioData(data);
  } catch {
    throw new TrackFileError('decode', tr("This browser couldn't decode the track audio. The file may be damaged or in an unsupported format."));
  }
}

export function computePeaks(buffers: AudioBuffer[], delaySec: number, durationSec: number, buckets = 1200): Float32Array {
  const out = new Float32Array(buckets * 2);
  if (!buffers.length) return out;
  const sr = buffers[0].sampleRate;
  const start = Math.max(0, Math.round(delaySec * sr));
  const len = Math.min(Math.round(durationSec * sr), buffers[0].length - start);
  const chans = buffers.flatMap((b) => Array.from({ length: b.numberOfChannels }, (_, c) => ({ data: b.getChannelData(c), w: 1 / b.numberOfChannels })));
  const per = len / buckets;
  for (let k = 0; k < buckets; k++) {
    const i0 = start + Math.floor(k * per);
    const i1 = start + Math.floor((k + 1) * per);
    let mn = 0;
    let mx = 0;
    for (let i = i0; i < i1; i++) {
      let s = 0;
      for (const ch of chans) s += ch.data[i] * ch.w;
      if (s < mn) mn = s;
      if (s > mx) mx = s;
    }
    out[k * 2] = mn;
    out[k * 2 + 1] = mx;
  }
  // normalise for display (true shape preserved; scale only)
  let m = 0;
  for (let i = 0; i < out.length; i++) m = Math.max(m, Math.abs(out[i]));
  if (m > 0) for (let i = 0; i < out.length; i++) out[i] /= m;
  return out;
}

/** Fetch (cache-first), decode and calibrate all playback files of a track. */
export async function loadTrackAudio(track: BackingTrack, signal?: AbortSignal): Promise<LoadedTrack> {
  const hasStems = track.stems.length > 0;
  const refs = hasStems
    ? track.stems.map((s) => ({ id: s.id, label: s.label, role: s.role as LoadedStem['role'], file: s.file, onsetSec: s.onsetSec }))
    : [{ id: 'mix', label: tr('Full mix'), role: 'mix' as const, file: track.mix.file, onsetSec: track.mix.onsetSec }];
  const datas = await Promise.all(refs.map((r) => fetchTrackFile(r.file, signal)));
  if (signal?.aborted) throw new TrackFileError('aborted', tr('Loading was cancelled.'));
  const buffers = await Promise.all(datas.map((d) => decode(d)));

  // Codec-delay calibration: every file was encoded identically, so they share
  // one delay. Take the median of per-file measurements (robust to MP3 smearing
  // of a single transient; measured ≈ 25.06 ms = 1105 samples in Chromium).
  const measured = buffers
    .map((b, i) => detectOnsetSec(b) - refs[i].onsetSec)
    .filter((d) => d >= -0.002 && d <= MAX_DELAY_SEC)
    .sort((a, b) => a - b);
  const delaySec = measured.length ? Math.max(0, measured[Math.floor((measured.length - 1) / 2)]) : 0;

  const stems: LoadedStem[] = refs.map((r, i) => ({ id: r.id, label: r.label, role: r.role, buffer: buffers[i] }));
  const peaks = computePeaks(buffers, delaySec, track.durationSec);
  return { track, stems, delaySec, hasStems, peaks };
}
