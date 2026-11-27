import { Redirect, useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { startDevPreview } from '@/navigation/guard';
import { space } from '@/theme';

const devLinks: { label: string; href: Href }[] = [
  { label: 'Girl app', href: '/(girl)/(tabs)/dhundo' },
  { label: 'Boy app', href: '/(boy)/(tabs)/requests' },
  { label: 'Login flow', href: '/(auth)/login' },
  { label: 'Components', href: '/dev/components' },
  { label: 'Account states', href: '/dev/states' },
  { label: 'Supabase check', href: '/dev/supabase' },
];

export default function DevMenu() {
  const router = useRouter();

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <Screen edges={['bottom']}>
      <View style={styles.body}>
        <AppText variant="display">Choosy</AppText>
        <AppText color="textSecondary" style={styles.subtitle}>
          Previews skip the routing guard until your sign-in state changes.
        </AppText>
        {devLinks.map((link) => (
          <Button
            key={link.label}
            label={link.label}
            variant="secondary"
            onPress={() => {
              startDevPreview();
              router.push(link.href);
            }}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: space.md },
  subtitle: { marginBottom: space.md },
});
