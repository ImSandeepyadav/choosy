import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, BottomSheet, Button, Icon, IconButton } from '@/components';
import { useDeleteAccount } from '@/hooks/use-delete-account';
import { colors, fontFamily, space } from '@/theme';

// Account deletion (required by Google Play). Not in the design; built from its parts.
// The steps live in useDeleteAccount (D-022).

const GONE = [
  'Your profile, photos, videos and voice recordings',
  'Your verification selfie and video',
  'All your chats and friendships',
  'Your coins, Premium or Plus (no refunds for unused coins)',
];

export default function DeleteAccountScreen() {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const remove = useDeleteAccount();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>Delete your account</AppText>
        <AppText color="textSecondary">{"This can't be undone. Everything below is deleted for good:"}</AppText>
        <View style={styles.card}>
          {GONE.map((g) => (
            <View key={g} style={styles.row}>
              <Icon name="close" size={18} color={colors.danger} />
              <AppText style={styles.flex}>{g}</AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" color="textSecondary">
          If you only want a break, just log out instead.
        </AppText>
        {remove.error && <AppText color="danger">{remove.error}</AppText>}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Delete my account" variant="danger" onPress={() => setConfirm(true)} />
        <Button label="Keep my account" variant="text" size={48} onPress={() => router.back()} style={styles.stretch} />
      </View>
      <BottomSheet visible={confirm} onClose={() => !remove.busy && setConfirm(false)} title="Delete everything?">
        <AppText color="textSecondary">Your account, chats and media are removed now. You can sign up again later as a new user.</AppText>
        <View style={styles.sheetButtons}>
          <Button
            label={remove.busy ? 'Deleting…' : 'Yes, delete my account'}
            variant="danger"
            disabled={remove.busy}
            onPress={async () => {
              if (!(await remove.run())) setConfirm(false);
            }}
          />
          <Button label="Go back" variant="text" size={48} disabled={remove.busy} onPress={() => setConfirm(false)} style={styles.stretch} />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { paddingHorizontal: space.screenX, paddingTop: space.sm },
  content: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: space.xxl, gap: 14 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 34 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1 },
  footer: { paddingHorizontal: space.screenX, paddingBottom: space.sm, gap: 4 },
  stretch: { alignSelf: 'stretch' },
  sheetButtons: { gap: space.xs, marginTop: space.lg },
});
