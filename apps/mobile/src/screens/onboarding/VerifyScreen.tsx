import type { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppText, Button, CameraStage, Icon, IconButton, InfoNote, Screen, StagePill, StepHeader, type IconName } from '@/components';
import { CONTENT_TYPES, toJpeg, uploadFile } from '@/lib/media';
import { errorMessage, stepHref, stepsFor, VIDEO_SELFIE_SECONDS, type Role } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "03 Girl verify · 1/2" and "05 Boy verify · 1/4".
// Girl: live selfie, then a 10-second muted video selfie. Boy: live selfie only.
// Files go to verification/<uid>/selfie.jpg and video-selfie.mp4 (never shown to anyone).

type Phase = 'sent' | 'selfie' | 'video' | 'review' | 'uploading';

/** `retake`: after a rejected verification, opened from Discover / the waitlist. */
export function VerifyScreen({ role, mode = 'onboarding' }: { role: Role; mode?: 'onboarding' | 'retake' }) {
  const router = useRouter();
  const toast = useToast();
  const retake = mode === 'retake';
  const { session, profile, refreshProfile } = useAuth();
  const girl = role === 'girl';
  const alreadySent = !retake && profile?.onboarding_step !== 'verify' && profile?.verification_status !== 'not_started';

  const [phase, setPhase] = useState<Phase>(alreadySent ? 'sent' : 'selfie');
  const [ready, setReady] = useState(false);
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.min(VIDEO_SELFIE_SECONDS, Math.floor((Date.now() - started) / 1000))), 250);
    return () => clearInterval(id);
  }, [recording]);

  const next = stepHref(role, 'profile');

  // A new CameraView mounts per phase, so wait for it to be ready again.
  const goTo = (p: Phase) => {
    setReady(false);
    setPhase(p);
  };

  const takeSelfie = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    setError(null);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.9, shutterSound: false });
      setSelfieUri(await toJpeg(shot.uri, 1080, 0.85));
      goTo(girl ? 'video' : 'review');
    } catch (e) {
      console.warn('Selfie failed:', e);
      setError("Couldn't take the photo. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const recordVideo = async () => {
    if (!camera.current || recording) return;
    setError(null);
    setElapsed(0);
    setRecording(true);
    try {
      const result = await camera.current.recordAsync({ maxDuration: VIDEO_SELFIE_SECONDS });
      if (!result?.uri) throw new Error('No video');
      setVideoUri(result.uri);
      goTo('review');
    } catch (e) {
      console.warn('Video selfie failed:', e);
      setError("Couldn't record the video. Please try again.");
    } finally {
      setRecording(false);
    }
  };

  const submit = async () => {
    const uid = session?.user.id;
    if (!uid || !supabase || !selfieUri || (girl && !videoUri)) return;
    goTo('uploading');
    setError(null);
    try {
      await uploadFile('verification', `${uid}/selfie.jpg`, selfieUri, CONTENT_TYPES.jpeg);
      if (girl && videoUri) await uploadFile('verification', `${uid}/video-selfie.mp4`, videoUri, CONTENT_TYPES.mp4);
      const { error: rpcError } = await supabase.rpc('submit_verification');
      if (rpcError) throw rpcError;
      await refreshProfile();
      if (retake) {
        toast('Sent for review again');
        router.back();
      } else {
        router.push(next);
      }
    } catch (e) {
      console.warn('Verification upload failed:', e);
      setError(errorMessage(e));
      goTo('review');
    }
  };

  const restart = () => {
    setSelfieUri(null);
    setVideoUri(null);
    setError(null);
    goTo('selfie');
  };

  const live = phase === 'selfie' || phase === 'video';
  let caption = 'Keep your face inside the oval';
  if (phase === 'video') caption = recording ? 'Slowly turn your head left, then right' : 'Now a 10-second video selfie';

  const selfieDone = phase === 'video' || phase === 'review' || phase === 'uploading' || phase === 'sent';
  const videoDone = phase === 'review' || phase === 'uploading' || phase === 'sent';

  return (
    <Screen scroll contentStyle={styles.content}>
      {retake ? (
        <View style={styles.retakeHeader}>
          <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <StepHeader step={1} total={stepsFor(role).length} />
      )}
      <View style={styles.body}>
        <AppText style={styles.title}>{girl ? 'Verify first' : 'Take a live selfie'}</AppText>
        <AppText style={styles.subtitle}>
          {girl ? 'Two quick steps. It takes about a minute.' : 'So girls know you\'re real. Your profile will show "Selfie verified".'}
        </AppText>

        <CameraStage
          height={girl ? 250 : 340}
          live={live}
          mode={phase === 'video' ? 'video' : 'picture'}
          mute
          caption={live ? caption : undefined}
          cameraRef={camera}
          onReady={() => setReady(true)}
          key={phase}>
          {phase === 'video' && recording && (
            <StagePill>
              0:{String(elapsed).padStart(2, '0')} / 0:{VIDEO_SELFIE_SECONDS}
            </StagePill>
          )}
          {!live && <Preview selfieUri={selfieUri} sent={phase === 'sent'} girl={girl} />}
        </CameraStage>

        {girl ? (
          <View style={styles.card}>
            <StepRow icon="camera" title="Live selfie" note="Right now, in the app" done={selfieDone} divider />
            <StepRow icon="video" title="10-second video selfie" note="Just turn your head left and right" done={videoDone} />
          </View>
        ) : (
          <View style={styles.checks}>
            {['Good light, face the camera', 'Remove glasses or mask', 'Your selfie is only used for verification'].map((t) => (
              <View key={t} style={styles.checkRow}>
                <Icon name="check" size={20} color={colors.positive} />
                <AppText style={styles.checkText}>{t}</AppText>
              </View>
            ))}
          </View>
        )}

        {girl && (
          <InfoNote icon="shield" tone="green">
            These are only for verification. No boy will ever see them.
          </InfoNote>
        )}

        {error && (
          <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        )}
      </View>

      <View style={styles.footer}>
        {phase === 'selfie' && <Button label="Take selfie" icon="camera" disabled={!ready || busy} onPress={takeSelfie} />}
        {phase === 'video' && (
          <Button
            label={recording ? `Recording… ${VIDEO_SELFIE_SECONDS - elapsed}s` : 'Record video selfie'}
            icon="video"
            disabled={!ready || recording}
            onPress={recordVideo}
          />
        )}
        {(phase === 'review' || phase === 'uploading') && (
          <>
            <Button label={phase === 'uploading' ? 'Uploading…' : 'Continue'} disabled={phase === 'uploading'} onPress={submit} />
            <Button label="Start again" variant="text" size={48} disabled={phase === 'uploading'} onPress={restart} style={styles.center} />
          </>
        )}
        {phase === 'sent' && (
          <>
            <Button label="Continue" onPress={() => router.push(next)} />
            {profile?.verification_status !== 'approved' && (
              <Button label="Retake" variant="text" size={48} onPress={restart} style={styles.center} />
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function Preview({ selfieUri, sent, girl }: { selfieUri: string | null; sent: boolean; girl: boolean }) {
  if (sent || !selfieUri) {
    return (
      <View style={styles.sent}>
        <View style={styles.sentIcon}>
          <Icon name="check" size={32} color={colors.positive} />
        </View>
        <Text style={styles.sentText}>Sent for review</Text>
      </View>
    );
  }
  return (
    <>
      <Image source={{ uri: selfieUri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Your selfie" />
      <View style={styles.readyPill}>
        <Icon name="check" size={16} color={colors.positive} />
        <Text style={styles.readyText}>{girl ? 'Selfie and video ready' : 'Selfie ready'}</Text>
      </View>
    </>
  );
}

function StepRow({ icon, title, note, done, divider }: { icon: IconName; title: string; note: string; done: boolean; divider?: boolean }) {
  return (
    <View style={[styles.stepRow, divider && styles.divider]}>
      <View style={[styles.stepIcon, done && styles.stepIconDone]}>
        <Icon name={done ? 'check' : icon} size={20} color={done ? colors.positive : colors.primary} />
      </View>
      <View style={styles.stepText}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="textSecondary">
          {done ? 'Done' : note}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  retakeHeader: { paddingTop: space.sm },
  body: { flex: 1, paddingTop: space.xl, gap: space.lg },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 34 },
  subtitle: { fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  stepIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  stepIconDone: { backgroundColor: colors.positiveTint },
  stepText: { flex: 1, gap: 2 },
  checks: { gap: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkText: { flex: 1 },
  footer: { paddingTop: space.md, paddingBottom: space.sm, gap: space.xs },
  center: { alignSelf: 'center' },
  sent: { alignItems: 'center', gap: 12 },
  sentIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.positiveTint, alignItems: 'center', justifyContent: 'center' },
  sentText: { fontFamily: fontFamily.body600, fontSize: 16, color: colors.surface },
  readyPill: {
    position: 'absolute',
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 32,
  },
  readyText: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.ink },
});
