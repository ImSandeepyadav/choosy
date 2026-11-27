import { useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Icon, IconButton, type IconName } from '@/components';
import { colors, fontFamily, space } from '@/theme';

// Design: "17b Safety tips".

const TIPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'chat', title: 'Keep the chat inside Choosy', body: 'Numbers and Insta IDs are blocked automatically until Level 4.' },
  { icon: 'eyeoff', title: 'Your photo, your choice', body: 'No one can see your photo without your yes.' },
  { icon: 'compass', title: 'Meet in a public place first', body: "A cafe, mall or gym. Tell a friend where you're going." },
  { icon: 'flag', title: 'Report anyone asking for money, coins or gifts', body: "There's no way to send money or coins to anyone on Choosy." },
  { icon: 'block', title: 'If it feels off, block', body: "He'll never be able to find you again." },
];

export default function SafetyTips() {
  const router = useRouter();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>Safety tips</AppText>
        {TIPS.map((t) => (
          <View key={t.title} style={styles.tip}>
            <View style={styles.icon}>
              <Icon name={t.icon} size={20} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.tipTitle}>{t.title}</Text>
              <AppText color="textSecondary" style={styles.tipBody}>
                {t.body}
              </AppText>
            </View>
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL('tel:112')} style={styles.emergency}>
          <Icon name="shield" size={20} color={colors.surface} />
          <Text style={styles.emergencyText}>In an emergency, call 112.</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { paddingHorizontal: space.screenX, paddingTop: space.sm },
  content: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: space.xxl, gap: 12 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 34, marginBottom: 4 },
  tip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, flexDirection: 'row', gap: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
  tipTitle: { fontFamily: fontFamily.body700, fontSize: 15, lineHeight: 20, color: colors.ink },
  tipBody: { fontSize: 14, lineHeight: 20 },
  emergency: { minHeight: 56, borderRadius: 16, backgroundColor: colors.danger, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  emergencyText: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.surface },
});
