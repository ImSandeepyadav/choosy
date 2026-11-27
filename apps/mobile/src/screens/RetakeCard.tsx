import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '@/components';
import type { ReviewState } from '@/hooks/use-review-status';
import { colors, fontFamily } from '@/theme';

// Retake flow: what the team rejected, why, and a button to redo it. Not in the design.

type Item = { key: 'selfie' | 'voice' | 'video'; label: string; href: Href };

const ITEMS: Item[] = [
  { key: 'selfie', label: 'Verification selfie', href: '/re-record/verify' },
  { key: 'voice', label: 'Voice intro', href: '/re-record/voice' },
  { key: 'video', label: 'Video intro', href: '/re-record/video' },
];

export function RetakeCard({ review }: { review: ReviewState }) {
  const router = useRouter();
  const rejected = ITEMS.filter((i) => review[i.key] === 'rejected');
  if (rejected.length === 0) return null;
  return (
    <View style={styles.card} accessibilityRole="alert">
      <View style={styles.head}>
        <Icon name="info" size={20} color={colors.danger} />
        <AppText style={styles.title}>Needs a retake</AppText>
      </View>
      {rejected.map((item) => (
        <View key={item.key} style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{item.label}</AppText>
            <AppText variant="caption" color="textSecondary">
              {review.reasons[item.key] ?? "It didn't meet the guidelines. Please try again."}
            </AppText>
          </View>
          <Button label="Retake" size={44} onPress={() => router.push(item.href)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FBE9E7', borderRadius: 20, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.danger },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
