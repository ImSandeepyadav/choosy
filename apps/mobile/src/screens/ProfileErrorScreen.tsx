import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

/** Signed in, but the profile row couldn't be loaded (offline, server error). */
export function ProfileErrorScreen() {
  const { refreshProfile, signOut } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    await refreshProfile();
    setRetrying(false);
  };

  return (
    <Screen>
      <View style={styles.body}>
        <AppText variant="title">Something went wrong. Please try again.</AppText>
        <Button label="Try again" disabled={retrying} onPress={retry} />
        <Button label="Sign out" variant="text" onPress={signOut} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: space.lg },
});
