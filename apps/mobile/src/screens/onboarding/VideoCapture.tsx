import { useEvent } from 'expo';
import type { CameraView } from 'expo-camera';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CameraStage, Icon, StagePill } from '@/components';
import { MIN_RECORDING_SECONDS } from '@/lib/onboarding';
import { colors, radius } from '@/theme';

export type Recording = { uri: string; durationMs: number };

const clock = (s: number) => `0:${String(s).padStart(2, '0')}`;

type RecorderProps = {
  height: number;
  maxSeconds: number;
  onRecorded: (recording: Recording) => void;
  onError: (message: string) => void;
};

/** Live front camera with the record button from frame 08. Records up to `maxSeconds` with sound. */
export function VideoRecorderStage({ height, maxSeconds, onRecorded, onError }: RecorderProps) {
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setElapsed(Math.min(maxSeconds, Math.floor((Date.now() - startedAt.current) / 1000))), 250);
    return () => clearInterval(id);
  }, [recording, maxSeconds]);

  const start = async () => {
    if (!camera.current || !ready) return;
    setElapsed(0);
    startedAt.current = Date.now();
    setRecording(true);
    try {
      const result = await camera.current.recordAsync({ maxDuration: maxSeconds });
      const durationMs = Math.min(maxSeconds * 1000, Date.now() - startedAt.current);
      if (!result?.uri) throw new Error('No video');
      if (durationMs < MIN_RECORDING_SECONDS * 1000) {
        onError(`Record at least ${MIN_RECORDING_SECONDS} seconds.`);
        return;
      }
      onRecorded({ uri: result.uri, durationMs });
    } catch (e) {
      console.warn('Video recording failed:', e);
      onError("Couldn't record the video. Please try again.");
    } finally {
      setRecording(false);
    }
  };

  const stop = () => {
    if (elapsed >= MIN_RECORDING_SECONDS) camera.current?.stopRecording();
  };

  return (
    <CameraStage
      height={height}
      guide="arch"
      live
      mode="video"
      needsMicrophone
      cameraRef={camera}
      onReady={() => setReady(true)}>
      <StagePill>
        {clock(elapsed)} / {clock(maxSeconds)}
      </StagePill>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Stop recording' : 'Record video'}
        accessibilityState={{ disabled: !ready || (recording && elapsed < MIN_RECORDING_SECONDS) }}
        onPress={recording ? stop : start}
        style={[styles.record, !ready && styles.dim]}>
        {recording ? <Icon name="stop" size={30} color={colors.danger} /> : <View style={styles.recordDot} />}
      </Pressable>
    </CameraStage>
  );
}

/** Plays a recorded clip on the dark stage, looping. Tap to pause. */
export function VideoPreviewStage({ uri, height }: { uri: string; height: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
      onPress={() => (isPlaying ? player.pause() : player.play())}
      style={[styles.preview, { height }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />
      {!isPlaying && (
        <View style={styles.playBadge}>
          <Icon name="play" size={28} color={colors.ink} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  record: {
    position: 'absolute',
    bottom: 16,
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 4,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordDot: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent },
  dim: { opacity: 0.5 },
  preview: { borderRadius: radius.xxl, overflow: 'hidden', backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  playBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
