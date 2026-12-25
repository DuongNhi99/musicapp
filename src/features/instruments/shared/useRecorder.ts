import { useCallback, useEffect, useRef, useState } from 'react';
import { NoteRecorder, type NoteEvent, type Recording } from '@/services/audio/NoteRecorder';
import { audioEngine } from '@/services/audio/AudioEngine';
import type { RecorderApi } from './RecorderPanel';

interface Target {
  noteOn(midi: number, vel: number, time: number): void;
  noteOff(midi: number, time: number): void;
}

/** Wraps NoteRecorder with React state. `onVisual` lets the UI light keys during playback. */
export function useRecorder(target: Target | null, onVisual?: (e: NoteEvent) => void) {
  const recRef = useRef(new NoteRecorder());
  const [isRecording, setRecording] = useState(false);
  const [isPlaying, setPlaying] = useState(false);
  const [recording, setRecordingData] = useState<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const visualRef = useRef(onVisual);
  visualRef.current = onVisual;

  useEffect(() => {
    if (!isRecording) return;
    let raf = 0;
    const loop = () => {
      setElapsed(audioEngine.now() - startedAt.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isRecording]);

  useEffect(() => {
    const r = recRef.current;
    return () => r.stopPlayback();
  }, []);

  const stopPlayback = useCallback(() => {
    recRef.current.stopPlayback();
    setPlaying(false);
  }, []);

  const api: RecorderApi = {
    isRecording,
    isPlaying,
    recording,
    start: () => {
      stopPlayback();
      startedAt.current = audioEngine.now();
      recRef.current.start();
      setRecording(true);
    },
    stop: () => {
      const r = recRef.current.stop();
      setRecording(false);
      setRecordingData(r);
    },
    play: (rec) => {
      const r = rec ?? recording;
      if (!r || !target) return;
      setPlaying(true);
      recRef.current.play(r, target, () => setPlaying(false), (e) => visualRef.current?.(e));
    },
    stopPlayback,
    load: (r) => setRecordingData(r),
  };

  const capture = useCallback((type: 'on' | 'off', midi: number, vel?: number, time?: number) => recRef.current.capture(type, midi, vel, time), []);

  return { api, capture, elapsed };
}
