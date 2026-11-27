import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, BottomSheet, Button, Icon, Portrait, Screen } from '@/components';
import { supabase } from '@/lib/supabase';
import { useAuth, type Profile } from '@/providers/AuthProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "02 Role" in design/html/Choosy Prototype (English).html.

type Role = NonNullable<Profile['role']>;

const cards: { role: Role; title: string; body: string; tone: number; long: boolean }[] = [
  { role: 'girl', title: "I'm a girl", body: 'You choose, and you make the first move.', tone: 2, long: true },
  { role: 'boy', title: "I'm a boy", body: 'Get known by your voice. The girl makes the first move.', tone: 1, long: false },
];

export default function RoleScreen() {
  const { refreshProfile, signOut } = useAuth();
  const [pending, setPending] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (!pending || !supabase) return;
    setSaving(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('set_my_role', { p_role: pending });
    setSaving(false);
    setPending(null);
    if (rpcError) {
      setError(rpcError.message === 'ROLE_LOCKED' ? 'This has already been chosen.' : 'Something went wrong. Please try again.');
      if (rpcError.message !== 'ROLE_LOCKED') return;
    }
    // The routing guard moves on once the profile has a role.
    await refreshProfile();
  };

  return (
    <Screen contentStyle={styles.content}>
      <AppText style={styles.title}>Who are you?</AppText>
      <AppText style={styles.subtitle}>This decides how Choosy works for you.</AppText>

      {cards.map((card) => (
        <Pressable
          key={card.role}
          accessibilityRole="button"
          accessibilityLabel={`${card.title}. ${card.body}`}
          onPress={() => {
            setError(null);
            setPending(card.role);
          }}
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
          <Portrait tone={card.tone} long={card.long} size={72} radius={20} />
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{card.title}</Text>
            <Text style={styles.cardBody}>{card.body}</Text>
          </View>
          <Icon name="chevron-right" size={20} color={colors.textSecondary} />
        </Pressable>
      ))}

      {error && (
        <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}

      <View style={styles.info}>
        <Icon name="info" size={20} color={colors.primary} />
        <Text style={styles.infoText}>This can only be changed later through support.</Text>
      </View>

      <Pressable accessibilityRole="button" onPress={signOut} style={styles.signOut} hitSlop={8}>
        <AppText variant="bodyStrong" color="primary">
          Sign out
        </AppText>
      </Pressable>

      <BottomSheet visible={pending !== null} onClose={() => !saving && setPending(null)} title="Are you sure?">
        <AppText color="textSecondary" style={styles.sheetBody}>
          Only support can change this later.
        </AppText>
        <View style={styles.sheetButtons}>
          <Button label={saving ? 'Saving…' : 'Yes, continue'} disabled={saving} onPress={confirm} />
          <Button label="Go back" variant="text" size={48} disabled={saving} onPress={() => setPending(null)} style={styles.goBack} />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 24, gap: 16 },
  title: { fontFamily: fontFamily.display700, fontSize: 36, lineHeight: 38 },
  subtitle: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, marginBottom: 8 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  cardPressed: { borderColor: colors.primary },
  cardText: { flex: 1, gap: 6 },
  cardTitle: { fontFamily: fontFamily.display700, fontSize: 22, lineHeight: 28, color: colors.ink },
  cardBody: { fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  info: {
    marginTop: 'auto',
    backgroundColor: colors.purpleTint,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoText: { flex: 1, fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 20, color: colors.ink },
  signOut: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginBottom: space.sm },
  sheetBody: { marginBottom: space.xxl },
  sheetButtons: { gap: space.sm },
  goBack: { alignSelf: 'center' },
});
