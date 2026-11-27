import { StyleSheet, View } from 'react-native';

import { AppText, Screen } from '@/components';
import { missingEnvVars } from '@/lib/supabase';
import { colors, radius, space } from '@/theme';

/** Shown by the root layout instead of crashing when the Supabase env vars are missing. */
export function ConfigErrorScreen() {
  return (
    <Screen>
      <View style={styles.body}>
        <AppText variant="title">App configuration is incomplete</AppText>
        <View style={styles.card}>
          <AppText variant="label" color="textSecondary">
            Missing
          </AppText>
          {missingEnvVars.map((name) => (
            <AppText key={name} variant="bodyStrong" color="danger" selectable>
              {name}
            </AppText>
          ))}
        </View>
        {__DEV__ && <AppText color="textSecondary">Fill apps/mobile/.env and restart Expo.</AppText>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: space.lg },
  card: {
    gap: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
  },
});
