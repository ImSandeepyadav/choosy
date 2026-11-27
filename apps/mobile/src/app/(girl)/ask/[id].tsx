import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppText, BlurPhoto, Button, IconButton, Screen } from '@/components';
import { api, type DiscoverStatus } from '@/lib/api';
import { errorCode, errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "13 Send a question". Pick one of four or write your own (5–140 characters).

const QUESTIONS = [
  'What do you do on weekends?',
  "What's your comfort food?",
  'What do your friends tease you about?',
  'When did you last help someone?',
];

export default function AskScreen() {
  const { id, name, blur } = useLocalSearchParams<{ id: string; name: string; blur?: string }>();
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState(0);
  const [own, setOwn] = useState('');
  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.discoverStatus().then(setStatus).catch(() => {});
  }, []);

  const left = status ? Math.max(0, status.questions_per_day - status.questions_today) : null;
  const text = own.trim().length > 0 ? own.trim() : QUESTIONS[picked];

  const send = async () => {
    if (text.length < 5) {
      setError('Write a question of 5 to 140 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.sendQuestion(id, text);
      toast(`Question sent to ${name}. He'll answer by voice.`);
      router.back();
    } catch (e) {
      const code = errorCode(e);
      setError(
        code === 'DAILY_QUESTION_LIMIT'
          ? status?.premium
            ? "You've used today's 5 questions. More tomorrow."
            : "You've used today's free question. Premium gives you 5 a day."
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <BlurPhoto blurPath={blur || null} size={40} radius={20} />
        <Text style={styles.headerText}>Question for {name}</Text>
      </View>

      <View style={styles.body}>
        <AppText style={styles.title}>Pick a question</AppText>
        <AppText color="textSecondary" style={styles.lead}>
          {name} will answer by voice. If you like it, send a request.
        </AppText>

        <View style={styles.options} accessibilityRole="radiogroup">
          {QUESTIONS.map((q, i) => {
            const on = own.trim().length === 0 && picked === i;
            return (
              <Pressable
                key={q}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setPicked(i);
                  setOwn('');
                }}
                style={[styles.option, on && styles.optionOn]}>
                <View style={[styles.dot, on && styles.dotOn]} />
                <Text style={styles.optionText}>{q}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.ownWrap}>
          <AppText variant="label" color="textSecondary">
            Or write your own
          </AppText>
          <TextInput
            accessibilityLabel="Or write your own"
            value={own}
            onChangeText={setOwn}
            placeholder="e.g. Your favourite place in Delhi?"
            placeholderTextColor="#A39BB3"
            multiline
            maxLength={140}
            style={styles.own}
          />
        </View>

        {error && (
          <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        )}
      </View>

      <View style={styles.footer}>
        {left !== null && (
          <AppText variant="label" color="textSecondary" style={styles.center}>
            {left === 0 ? 'No questions left today' : `${left} ${status?.premium ? '' : 'free '}${left === 1 ? 'question' : 'questions'} left today`}
          </AppText>
        )}
        <Button label={busy ? 'Sending…' : 'Send a question'} disabled={busy} onPress={send} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: space.sm },
  headerText: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  body: { flex: 1, paddingTop: 20, gap: 14 },
  title: { fontFamily: fontFamily.display700, fontSize: 28, lineHeight: 31 },
  lead: { fontSize: 15, lineHeight: 22 },
  options: { gap: 8 },
  option: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.purpleTint },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#8E86A0', backgroundColor: colors.surface },
  dotOn: { borderColor: colors.primary, borderWidth: 7 },
  optionText: { flex: 1, fontFamily: fontFamily.body500, fontSize: 15, color: colors.ink },
  ownWrap: { gap: 6 },
  own: {
    height: 96,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingTop: 12,
    fontFamily: fontFamily.body400,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  footer: { paddingTop: 12, paddingBottom: space.sm, gap: 10 },
  center: { textAlign: 'center' },
});
