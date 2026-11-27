import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, BottomSheet, Button, Screen } from '@/components';
import { useDeleteAccount } from '@/hooks/use-delete-account';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

// A suspended user can still delete their account (Google Play requires it for everyone).
// If they sign up again with the same Google account, it starts suspended (D-023).

export function BannedScreen() {
  const { signOut } = useAuth();
  const remove = useDeleteAccount();
  const [confirm, setConfirm] = useState(false);
  return (
    <Screen>
      <View style={styles.body}>
        <AppText variant="title">Your account has been suspended.</AppText>
        <View style={styles.buttons}>
          <Button label="Sign out" variant="secondary" onPress={signOut} />
          <Button
            label="Delete my account"
            variant="text"
            size={48}
            textColor={colors.danger}
            onPress={() => setConfirm(true)}
            style={styles.stretch}
          />
        </View>
      </View>
      <BottomSheet visible={confirm} onClose={() => !remove.busy && setConfirm(false)} title="Delete everything?">
        <AppText color="textSecondary">Your account, chats and media are removed now. This can&apos;t be undone.</AppText>
        {remove.error && <AppText color="danger">{remove.error}</AppText>}
        <View style={styles.sheetButtons}>
          <Button
            label={remove.busy ? 'Deleting…' : 'Yes, delete my account'}
            variant="danger"
            disabled={remove.busy}
            onPress={remove.run}
          />
          <Button
            label="Go back"
            variant="text"
            size={48}
            disabled={remove.busy}
            onPress={() => setConfirm(false)}
            style={styles.stretch}
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: space.xxl },
  buttons: { gap: space.xs },
  stretch: { alignSelf: 'stretch' },
  sheetButtons: { gap: space.xs, marginTop: space.lg },
});
