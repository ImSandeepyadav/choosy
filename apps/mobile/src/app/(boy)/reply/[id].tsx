import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, BlurPhoto, Button, Icon, IconButton, InfoNote, Screen, VoicePlayer } from '@/components';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { api } from '@/lib/api';
import { CONTENT_TYPES, uploadFile } from '@/lib/media';
import { errorMessage } from '@/lib/onboarding';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "29 Voice reply". Up to 30 seconds, uploaded to voice-replies/<boy>/<question>.m4a.

const MAX = 30;
const clock = (s: number) => `0:${String(s).padStart(2, '0')}`;

export default function VoiceReplyScreen() {
  const { id, name, text, blur } = useLocalSearchParams<{ id: string; name: string; text: string; blur?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { session } = useAuth();
  const rec = useVoiceRecorder(MAX, 2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const uid = session?.user.id;
    if (!rec.take || !uid) return;
    setBusy(true);
    setError(null);
    try {
      const path = `${uid}/${id}.m4a`;
      await uploadFile('voice-replies', path, rec.take.uri, CONTENT_TYPES.m4a);
      await api.answerQuestion(id, path, rec.take.durationMs);
      toast(`Reply sent. ${name} decides next.`);
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const bars = Array.from({ length: 36 }, (_, i) => 0.22 + 0.78 * Math.abs(Math.sin(i * 0.9 + 5) * Math.cos(i * 0.37 + 10)));
  const progress = rec.recording ? rec.elapsed / MAX : 0;

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <BlurPhoto blurPath={blur || null} size={40} radius={20} long />
        <Text style={styles.headerText}>{name}&apos;s question</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.questionCard}>
          <Text style={styles.asked}>{name} asked</Text>
          <Text style={styles.question}>{text}</Text>
        </View>

        <View style={styles.recordArea}>
          {rec.take ? (
            <View style={styles.player}>
              <VoicePlayer key={rec.take.uri} uri={rec.take.uri} seconds={Math.round(rec.take.durationMs / 1000)} />
            </View>
          ) : (
            <>
              <View style={styles.wave} importantForAccessibility="no-hide-descendants">
                {bars.map((h, i) => (
                  <View
                    key={i}
                    style={[styles.bar, { height: `${Math.round(h * 100)}%`, backgroundColor: i / bars.length < progress ? colors.primary : '#C9BFD8' }]}
                  />
                ))}
              </View>
              <Text style={styles.timer}>
                {clock(rec.elapsed)} <Text style={styles.timerMax}>/ {clock(MAX)}</Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={rec.recording ? 'Stop recording' : 'Record'}
                onPress={rec.recording ? rec.stop : rec.start}
                style={styles.recordButton}>
                {rec.recording ? <View style={styles.stopSquare} /> : <Icon name="mic" size={38} color={colors.ink} />}
              </Pressable>
            </>
          )}
          {(rec.take || rec.recording) && (
            <Button
              label="Record again"
              variant="text"
              size={44}
              icon="refresh"
              disabled={busy}
              style={styles.center}
              onPress={async () => {
                if (rec.recording) await rec.stop();
                rec.reset();
                rec.start();
              }}
            />
          )}
        </View>

        {rec.denied && (
          <View style={styles.denied}>
            <AppText color="danger" variant="bodyStrong">
              Choosy needs your microphone to record a reply.
            </AppText>
            <Button label="Open settings" variant="secondary" size={44} onPress={() => Linking.openSettings()} />
          </View>
        )}
        <InfoNote>{`Don't say your number or Insta ID. After you reply, ${name} decides whether to send a request.`}</InfoNote>
        {(error || rec.error) && (
          <AppText variant="bodyStrong" color="danger">
            {error ?? rec.error}
          </AppText>
        )}
      </View>
      <View style={styles.footer}>
        <Button label={busy ? 'Sending…' : 'Send reply'} disabled={!rec.take || busy} onPress={send} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: space.sm },
  headerText: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  body: { flex: 1, paddingTop: 20, gap: 16 },
  questionCard: { backgroundColor: colors.primary, borderRadius: 24, padding: 20, gap: 8 },
  asked: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.purpleTint },
  question: { fontFamily: fontFamily.display700, fontSize: 26, lineHeight: 31, color: colors.surface },
  recordArea: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  wave: { alignSelf: 'stretch', height: 56, flexDirection: 'row', alignItems: 'center', gap: 3 },
  bar: { flex: 1, borderRadius: 2 },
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
  stopSquare: { width: 30, height: 30, borderRadius: 6, backgroundColor: colors.ink },
  player: { alignSelf: 'stretch', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16 },
  denied: { gap: space.sm },
  footer: { paddingTop: 12 },
  center: { alignSelf: 'center' },
});
