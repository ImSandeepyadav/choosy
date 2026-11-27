import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily } from '@/theme';

/** Splash-style loader shown while the session and profile load. Matches the Login background. */
export function LoadingScreen() {
  return (
    <View style={styles.root} accessibilityLabel="Loading">
      <Text style={styles.logo}>Choosy</Text>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, backgroundColor: colors.primary },
  logo: { fontFamily: fontFamily.display800, fontSize: 30, lineHeight: 36, color: colors.accent },
});
