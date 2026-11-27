import NetInfo from '@react-native-community/netinfo';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '@/components';
import { colors, fontFamily, space } from '@/theme';

// Design: "S13 No internet". Shown over the app while the device is offline.

export function OfflineScreen() {
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <View style={styles.icon}>
        <Icon name="wifioff" size={44} color={colors.textSecondary} strokeWidth={1.6} />
      </View>
      <AppText style={styles.title}>No internet</AppText>
      <AppText color="textSecondary" style={styles.body}>
        {"Chats and feed will update automatically once you're back online."}
      </AppText>
      <Button label="Try again" icon="refresh" size={48} onPress={() => NetInfo.refresh()} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 36, backgroundColor: colors.ground },
  icon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 34, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: { alignSelf: 'center', marginTop: space.xs },
});
