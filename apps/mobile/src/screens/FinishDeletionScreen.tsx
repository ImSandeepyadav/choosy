import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { useDeleteAccount } from '@/hooks/use-delete-account';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

// Shown when account deletion started but didn't finish (app closed half way). Deletion is
// one-way (D-022): the account is locked, so the only ways out are finishing or signing out.

export function FinishDeletionScreen() {
  const { signOut } = useAuth();
  const remove = useDeleteAccount();
  return (
    <Screen>
      <View style={styles.body}>
        <View style={styles.text}>
          <AppText variant="title">Your account is being deleted.</AppText>
          <AppText color="textSecondary">
            {"Deleting didn't finish last time. Your chats have ended and your profile is hidden. Finish now to remove everything."}
          </AppText>
          {remove.error && <AppText color="danger">{remove.error}</AppText>}
        </View>
        <View style={styles.buttons}>
          <Button
            label={remove.busy ? 'Deleting…' : 'Finish deleting'}
            variant="danger"
            disabled={remove.busy}
            onPress={remove.run}
          />
          <Button label="Sign out" variant="text" size={48} disabled={remove.busy} onPress={signOut} style={styles.stretch} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: space.xxl },
  text: { gap: space.sm },
  buttons: { gap: space.xs },
  stretch: { alignSelf: 'stretch' },
});
