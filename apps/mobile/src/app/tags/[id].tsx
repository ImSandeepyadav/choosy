import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppText, BlurPhoto, Button, Chip, Icon, IconButton, Screen } from '@/components';
import { api, type ChatState } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "26 Give tags". Positive words only, anonymous, never shown as counts.

const TAGS = [
  { key: 'respectful', label: 'Respectful' },
  { key: 'listener', label: 'Good listener' },
  { key: 'funny', label: 'Funny' },
  { key: 'helpful', label: 'Helpful' },
];

export default function GiveTagsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<ChatState | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .chatState(id)
      .then((s) => {
        setState(s);
        setPicked(s.tags_given ?? []);
      })
      .catch((e) => toast(errorMessage(e)));
  }, [id, toast]);

  const name = state?.partner.first_name ?? '';
  const save = async () => {
    setBusy(true);
    try {
      await api.giveTags(id, picked);
      toast(picked.length ? `Tags saved for ${name}` : 'Tags removed');
      router.back();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <BlurPhoto blurPath={state?.partner.blur_path} size={40} radius={20} tone={1} locked={false} />
        <Text style={styles.headerName}>{name}</Text>
      </View>
      <View style={styles.body}>
        <AppText style={styles.title}>{`What kind of friend is ${name}?`}</AppText>
        <AppText color="textSecondary">Positive tags only. Pick as many as fit.</AppText>
        <View style={styles.chips}>
          {TAGS.map((t) => (
            <Chip
              key={t.key}
              label={t.label}
              selected={picked.includes(t.key)}
              onPress={() => setPicked((p) => (p.includes(t.key) ? p.filter((k) => k !== t.key) : [...p, t.key]))}
            />
          ))}
        </View>
        <View style={styles.info}>
          <View style={styles.row}>
            <Icon name="eyeoff" size={18} color={colors.primary} />
            <AppText style={styles.flex}>Your name is never shown. Tags stay anonymous.</AppText>
          </View>
          <View style={styles.row}>
            <Icon name="info" size={18} color={colors.primary} />
            <AppText style={styles.flex}>Tags show as words on a profile, never as counts.</AppText>
          </View>
        </View>
        <Button
          label="Something wrong? Report"
          variant="text"
          size={44}
          icon="flag"
          onPress={() => router.replace({ pathname: '/report/[id]', params: { id, name } })}
          style={styles.report}
        />
      </View>
      <View style={styles.footer}>
        <Button label={busy ? 'Saving…' : 'Give tags'} disabled={busy || !state} onPress={save} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: space.sm },
  headerName: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  body: { flex: 1, paddingTop: 22, gap: 16 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 33 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  info: { backgroundColor: colors.purpleTint, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1, fontSize: 14 },
  report: { paddingHorizontal: 0 },
  footer: { paddingTop: 12 },
});
