import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppText, Button, Icon, Screen } from '@/components';
import { colors, fontFamily, space } from '@/theme';

// Design: "14 Sent".

export default function SentScreen() {
  const { name, left } = useLocalSearchParams<{ name: string; left?: string }>();
  const router = useRouter();
  const n = Number(left ?? 0);
  return (
    <Screen>
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon name="check" size={48} color={colors.positive} strokeWidth={2.4} />
        </View>
        <AppText style={styles.title}>Sent</AppText>
        <AppText style={styles.body}>{name} got your request. If he accepts, the chat opens. Your photo stays blurred.</AppText>
        <View style={styles.pill}>
          <Text style={styles.pillText}>
            {n} {n === 1 ? 'request' : 'requests'} left today
          </Text>
        </View>
      </View>
      <View style={styles.footer}>
        <Button label="Back to feed" onPress={() => router.dismissTo('/(girl)/(tabs)/dhundo')} />
        <Button label="See chats" variant="tint" onPress={() => router.dismissTo('/(girl)/(tabs)/chats')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 8 },
  badge: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.positiveTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamily.display700, fontSize: 36, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: 'center' },
  pill: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.purpleTint, justifyContent: 'center' },
  pillText: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.primary },
  footer: { paddingTop: space.md, paddingBottom: space.sm, gap: space.sm },
});
