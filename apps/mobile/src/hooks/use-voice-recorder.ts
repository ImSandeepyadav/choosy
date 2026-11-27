import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { MIN_RECORDING_SECONDS } from '@/lib/onboarding';

export type VoiceTake = { uri: string; durationMs: number };

/**
 * Microphone recording up to `maxSeconds` (voice reply, chat voice notes). Stops itself at the
 * limit; takes shorter than MIN_RECORDING_SECONDS are refused.
 */
export function useVoiceRecorder(maxSeconds: number, minSeconds = MIN_RECORDING_SECONDS) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<VoiceTake | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const stopping = useRef(false);

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    const durationMs = Math.min(maxSeconds * 1000, Date.now() - startedAt.current);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error('No recording');
      if (durationMs < minSeconds * 1000) setError(`Record at least ${minSeconds} seconds.`);
      else setTake({ uri, durationMs });
    } catch (e) {
      console.warn('Recording failed to stop:', e);
      setError("Couldn't save the recording. Please try again.");
    } finally {
      setRecording(false);
      stopping.current = false;
    }
  };

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(Math.min(maxSeconds, s));
      if (s >= maxSeconds) stop();
    }, 200);
    return () => clearInterval(id);
    // stop() only reads refs and the recorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, maxSeconds]);

  const start = async () => {
    setError(null);
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setDenied(true);
      return;
    }
    setDenied(false);
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setElapsed(0);
      setTake(null);
      setRecording(true);
    } catch (e) {
      console.warn('Recording failed to start:', e);
      setError("Couldn't start recording. Please try again.");
    }
  };

  const reset = () => {
    setTake(null);
    setElapsed(0);
    setError(null);
  };

  return { recording, elapsed, take, denied, error, start, stop, reset };
}
