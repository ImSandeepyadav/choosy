import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BlurPhoto, Button, Icon, IconButton } from '@/components';
import { api, type ChatState } from '@/lib/api';
import { colors, fontFamily, space } from '@/theme';

// Design: "25 Level up". Shown once per new level; marks it seen.

const COPY: Record<number, (name: string, girl: boolean) => string> = {
  2: (n) => `You and ${n} are now acquaintances. Voice notes are open.`,
  3: (n, girl) =>
    girl
      ? `You and ${n} are now friends. Both your photos and ${n}'s video are open for free, and you can give him tags.`
      : `You and ${n} are now friends. Both your photos are open for free.`,
  4: (n) => `You and ${n} are close friends. You can now share a number or Insta.`,
  5: (n) => `You and ${n} are Best Friends. Only you two can see this badge.`,
};

export default function LevelUpScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<ChatState | null>(null);

  useEffect(() => {
    api.chatState(id).then(setState).catch(() => {});
    api.markLevelSeen(id).catch(() => {});
  }, [id]);

  if (!state) return <View style={styles.safe} />;
  const girl = state.role === 'girl';
  const name = state.partner.first_name ?? '';
  const close = () => router.back();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="close" accessibilityLabel="Close" tone="white" color={colors.surface} style={styles.closeBtn} onPress={close} />
      </View>
      <View style={styles.body}>
        <View style={styles.pair}>
          <View style={styles.ring}>
            <BlurPhoto blurPath={null} size={104} radius={52} tone={2} long={girl} locked={false} />
          </View>
          <View style={[styles.ring, styles.overlap]}>
            <BlurPhoto blurPath={state.partner.blur_path} size={104} radius={52} tone={1} long={!girl} locked={state.level < 3} />
          </View>
        </View>
        <View style={styles.bar}>
          {[1, 2, 3, 4, 5].map((n) => (
            <View key={n} style={[styles.seg, n <= state.level && styles.segOn]} />
          ))}
        </View>
        <Text style={styles.levelLabel}>Level {state.level}</Text>
        <Text style={styles.levelName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {state.level_name}
        </Text>
        <Text style={styles.copy}>{(COPY[state.level] ?? COPY[2])(name, girl)}</Text>
        {state.level === 3 && (
          <View style={styles.note}>
            <Icon name="info" size={18} color={colors.accent} />
            <Text style={styles.noteText}>Photos stay private to the two of you.</Text>
          </View>
        )}
      </View>
      <View style={styles.footer}>
        {state.level >= 3 && (
          <Button
            label={girl ? 'See photos' : 'See her photos'}
            onPress={() => router.replace({ pathname: '/media/[id]', params: { id } })}
            style={styles.marigold}
            textColor={colors.ink}
          />
        )}
        {girl && state.level >= 3 && (
          <Button
            label={`Tag ${name}`}
            variant="secondary"
            textColor={colors.surface}
            onPress={() => router.replace({ pathname: '/tags/[id]', params: { id } })}
            style={styles.ghost}
          />
        )}
        {state.level >= 3 ? (
          <Pressable accessibilityRole="button" onPress={close} style={styles.later}>
            <Text style={styles.laterText}>Later</Text>
          </Pressable>
        ) : (
          <Button label="Back to chat" onPress={close} style={styles.marigold} textColor={colors.ink} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  header: { paddingHorizontal: 12, paddingTop: 4 },
  closeBtn: { backgroundColor: 'rgba(255,255,255,0.12)' },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 32, gap: 18 },
  pair: { flexDirection: 'row' },
  ring: { width: 112, height: 112, borderRadius: 56, borderWidth: 4, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  overlap: { marginLeft: -24 },
  bar: { flexDirection: 'row', gap: 6, width: 180 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  segOn: { backgroundColor: colors.accent },
  levelLabel: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.accent },
  levelName: { fontFamily: fontFamily.display800, fontSize: 52, lineHeight: 56, color: colors.surface, marginTop: -12, textAlign: 'center' },
  copy: { fontFamily: fontFamily.body400, fontSize: 16, lineHeight: 24, color: colors.purpleTint, textAlign: 'center' },
  note: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  noteText: { flex: 1, fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 20, color: colors.surface },
  footer: { paddingHorizontal: space.screenX, paddingBottom: space.sm, gap: 8 },
  marigold: { backgroundColor: colors.accent },
  ghost: { backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,0.6)' },
  later: { height: 48, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontFamily: fontFamily.body600, fontSize: 15, color: colors.purpleTint },
});
