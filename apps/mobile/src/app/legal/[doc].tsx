import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, IconButton } from '@/components';
import { LEGAL_UPDATED, PRIVACY, TERMS } from '@/lib/legal';
import { colors, fontFamily, space } from '@/theme';

// Terms and Privacy, opened from Login and My profile.

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const router = useRouter();
  const content = doc === 'privacy' ? PRIVACY : TERMS;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>{content.title}</AppText>
        <AppText variant="caption" color="textSecondary">
          Last updated {LEGAL_UPDATED}
        </AppText>
        {content.sections.map((s) => (
          <View key={s.heading} style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              {s.heading}
            </Text>
            {s.paragraphs.map((p, i) => (
              <AppText key={i} style={styles.paragraph}>
                {p}
              </AppText>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { paddingHorizontal: space.screenX, paddingTop: space.sm },
  content: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: space.xxxl, gap: 6 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 34 },
  section: { marginTop: 18, gap: 8 },
  heading: { fontFamily: fontFamily.body700, fontSize: 17, color: colors.ink },
  paragraph: { fontSize: 15, lineHeight: 23 },
});
