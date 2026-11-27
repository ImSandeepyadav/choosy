import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, Button, Icon, IconButton, InfoNote, Screen, StepHeader, VoicePlayer } from '@/components';
import { CONTENT_TYPES, newObjectId, signedUrls, uploadFile } from '@/lib/media';
import { errorMessage, MIN_RECORDING_SECONDS, stepHref, stepsFor, VOICE_MAX_SECONDS, VOICE_QUESTIONS } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "07 Voice intro · 3/4". Up to 20 seconds, answering an app question.
// Uploads to voice-intros/<uid>/intro-<id>.m4a, then submit_voice_intro.

type Take = { uri: string; durationMs: number; saved: boolean };

const clock = (s: number) => `0:${String(s).padStart(2, '0')}`;

/** `rerecord`: opened from My profile (frame 34). The new intro goes to review; the old one stays live until then. */
export function VoiceIntroScreen({ mode = 'onboarding' }: { mode?: 'onboarding' | 'rerecord' }) {
  const router = useRouter();
  const toast = useToast();
  const rerecord = mode === 'rerecord';
  const { session, profile, refreshProfile } = useAuth();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [denied, setDenied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const uid = session?.user.id;
  const question = VOICE_QUESTIONS[questionIndex];
  const next = stepHref('boy', 'video');

  // Coming back after the intro was sent: show the saved one.
  useEffect(() => {
    if (!supabase || !uid || rerecord || profile?.onboarding_step === 'voice') return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase!
        .from('voice_intros')
        .select('storage_path, question, duration_ms')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data || cancelled) return;
      const urls = await signedUrls('voice-intros', [data.storage_path]);
      if (cancelled || !urls[data.storage_path]) return;
      const i = VOICE_QUESTIONS.indexOf(data.question as (typeof VOICE_QUESTIONS)[number]);
      if (i >= 0) setQuestionIndex(i);
      setTake({ uri: urls[data.storage_path], durationMs: data.duration_ms, saved: true });
    })();
    return () => {
      cancelled = true;
    };
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopping = useRef(false);
  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    const durationMs = Math.min(VOICE_MAX_SECONDS * 1000, Date.now() - startedAt.current);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error('No recording');
      if (durationMs < MIN_RECORDING_SECONDS * 1000) {
        setError(`Record at least ${MIN_RECORDING_SECONDS} seconds.`);
      } else {
        setTake({ uri, durationMs, saved: false });
      }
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
      setElapsed(Math.min(VOICE_MAX_SECONDS, s));
      if (s >= VOICE_MAX_SECONDS) stop();
    }, 200);
    return () => clearInterval(id);
    // stop() reads refs and the recorder only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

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

  const anotherQuestion = () => {
    setTake(null);
    setQuestionIndex((i) => (i + 1) % VOICE_QUESTIONS.length);
  };

  const submit = async () => {
    if (!take || !uid || !supabase) return;
    if (take.saved) {
      router.push(next);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const path = `${uid}/intro-${newObjectId()}.m4a`;
      await uploadFile('voice-intros', path, take.uri, CONTENT_TYPES.m4a);
      const { error: rpcError } = await supabase.rpc('submit_voice_intro', {
        p_path: path,
        p_question: question,
        p_duration_ms: take.durationMs,
      });
      if (rpcError) throw rpcError;
      await refreshProfile();
      setTake({ ...take, saved: true });
      if (rerecord) {
        toast('New voice intro sent for review');
        router.back();
      } else {
        router.push(next);
      }
    } catch (e) {
      console.warn('Voice intro upload failed:', e);
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace(stepHref('boy', 'profile')));

  return (
    <Screen scroll contentStyle={styles.content}>
      {rerecord ? (
        <View style={styles.rerecordHeader}>
          <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <StepHeader step={3} total={stepsFor('boy').length} onBack={recording ? undefined : back} />
      )}
      <View style={styles.body}>
        <AppText style={styles.title}>Voice intro</AppText>
        <AppText style={styles.subtitle}>
          The most important part of your profile. Girls hear your voice first; your photo comes later.
        </AppText>

        <View style={styles.questionCard}>
          <Text style={styles.questionLabel}>Question from the app</Text>
          <Text style={styles.question}>{question}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={anotherQuestion}
            disabled={recording || saving}
            style={[styles.another, (recording || saving) && styles.dim]}>
            <Icon name="refresh" size={18} color={colors.accent} />
            <Text style={styles.anotherText}>Get another question</Text>
          </Pressable>
        </View>

        <View style={styles.recordArea}>
          {take ? (
            <View style={styles.playerCard}>
              <VoicePlayer key={take.uri} uri={take.uri} seconds={Math.round(take.durationMs / 1000)} />
              <Button label="Record again" variant="text" size={44} icon="mic" disabled={saving} onPress={start} style={styles.center} />
            </View>
          ) : (
            <>
              <Text style={styles.timer}>
                {clock(elapsed)} <Text style={styles.timerMax}>/ {clock(VOICE_MAX_SECONDS)}</Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={recording ? 'Stop recording' : 'Record'}
                onPress={recording ? stop : start}
                style={({ pressed }) => [styles.recordButton, pressed && styles.recordPressed]}>
                <Icon name={recording ? 'stop' : 'mic'} size={38} color={colors.ink} />
              </Pressable>
              <AppText color="textSecondary">{recording ? 'Tap to stop' : 'Tap to record'}</AppText>
            </>
          )}
        </View>

        {denied && (
          <View style={styles.denied}>
            <AppText color="danger" variant="bodyStrong">
              Choosy needs your microphone to record your voice intro.
            </AppText>
            <Button label="Open settings" variant="secondary" size={44} onPress={() => Linking.openSettings()} />
          </View>
        )}

        <InfoNote>{"Don't say your number or Insta ID, or the intro will be rejected."}</InfoNote>

        {error && (
          <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        )}
      </View>

      <View style={styles.footer}>
        <Button label={saving ? 'Uploading…' : rerecord ? 'Send for review' : 'Next'} disabled={!take || saving || recording} onPress={submit} />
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
  questionCard: { backgroundColor: colors.primary, borderRadius: 24, padding: 20, gap: 10 },
  questionLabel: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.purpleTint },
  question: { fontFamily: fontFamily.display700, fontSize: 24, lineHeight: 29, color: colors.surface },
  another: { alignSelf: 'flex-start', height: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  anotherText: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.accent },
  dim: { opacity: 0.5 },
  recordArea: { flexGrow: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 18 },
  timer: { fontFamily: fontFamily.display700, fontSize: 40, color: colors.ink, fontVariant: ['tabular-nums'] },
  timerMax: { fontFamily: fontFamily.display600, fontSize: 24, color: colors.textSecondary },
  recordButton: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 8,
    borderColor: colors.purpleTint,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordPressed: { opacity: 0.85 },
  playerCard: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 16,
    gap: 8,
  },
  denied: { gap: space.sm },
  footer: { paddingTop: space.md, paddingBottom: space.sm },
  center: { alignSelf: 'center' },
});
