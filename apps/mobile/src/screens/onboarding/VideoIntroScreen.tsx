import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, IconButton, Screen, StepHeader } from '@/components';
import { CONTENT_TYPES, newObjectId, uploadFile } from '@/lib/media';
import { errorMessage, stepHref, stepsFor, VIDEO_INTRO_MAX_SECONDS } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

import { VideoPreviewStage, VideoRecorderStage, type Recording } from './VideoCapture';

// Design: "08 Video intro · 4/4". 15 seconds, front camera, in the app only.
// Uploads to profile-media/<uid>/intro-video-<id>.mp4, then submit_video_intro finishes onboarding.

const STAGE_HEIGHT = 380;

/** `rerecord`: opened from My profile (frame 34). */
export function VideoIntroScreen({ mode = 'onboarding' }: { mode?: 'onboarding' | 'rerecord' }) {
  const router = useRouter();
  const toast = useToast();
  const rerecord = mode === 'rerecord';
  const { session, refreshProfile } = useAuth();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const uid = session?.user.id;
    if (!recording || !uid || !supabase) return;
    setSaving(true);
    setError(null);
    try {
      const path = `${uid}/intro-video-${newObjectId()}.mp4`;
      await uploadFile('profile-media', path, recording.uri, CONTENT_TYPES.mp4);
      const { error: rpcError } = await supabase.rpc('submit_video_intro', { p_path: path, p_duration_ms: recording.durationMs });
      if (rpcError) throw rpcError;
      // Onboarding is done: the routing guard takes over from here.
      await refreshProfile();
      if (rerecord) {
        toast('New video intro sent for review');
        router.back();
      }
    } catch (e) {
      console.warn('Video intro upload failed:', e);
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace(stepHref('boy', 'voice')));

  return (
    <Screen scroll contentStyle={styles.content}>
      {rerecord ? (
        <View style={styles.rerecordHeader}>
          <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <StepHeader step={4} total={stepsFor('boy').length} onBack={saving ? undefined : back} />
      )}
      <View style={styles.body}>
        <AppText style={styles.title}>Video intro</AppText>
        <AppText style={styles.subtitle}>15 seconds, recorded in the app only. No gallery uploads.</AppText>

        {recording ? (
          <VideoPreviewStage uri={recording.uri} height={STAGE_HEIGHT} />
        ) : (
          <VideoRecorderStage
            height={STAGE_HEIGHT}
            maxSeconds={VIDEO_INTRO_MAX_SECONDS}
            onRecorded={(r) => {
              setError(null);
              setRecording(r);
            }}
            onError={setError}
          />
        )}

        {recording ? (
          <Button label="Record again" variant="text" size={44} icon="refresh" disabled={saving} onPress={() => setRecording(null)} style={styles.center} />
        ) : (
          <View style={styles.checks}>
            {['Keep your shoulders in frame', 'Share one thing you love', "Don't show a number, Insta or link"].map((t) => (
              <View key={t} style={styles.checkRow}>
                <Icon name="check" size={20} color={colors.positive} />
                <AppText style={styles.checkText}>{t}</AppText>
              </View>
            ))}
          </View>
        )}

        {error && (
          <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        )}
      </View>

      <View style={styles.footer}>
        <Button label={saving ? 'Uploading…' : rerecord ? 'Send for review' : 'Go live'} disabled={!recording || saving} onPress={submit} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  rerecordHeader: { paddingTop: space.sm },
  body: { flex: 1, paddingTop: 18, gap: space.lg },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 32 },
  subtitle: { fontSize: 15, lineHeight: 22, color: colors.textSecondary },
  checks: { gap: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkText: { flex: 1 },
  footer: { paddingTop: space.md, paddingBottom: space.sm },
  center: { alignSelf: 'center' },
});
