import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Icon, InfoNote, ReviewList } from '@/components';
import { statusLabel, useReviewStatus } from '@/hooks/use-review-status';
import { useAuth } from '@/providers/AuthProvider';
import { RetakeCard } from '@/screens/RetakeCard';
import { colors, fontFamily, space } from '@/theme';

// Design: "09 Boy waitlist". Pull down to refresh; admission moves the guard to "You're in!".

export default function BoyWaitlist() {
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const { review, refresh, refreshing } = useReviewStatus();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}>
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>Your profile is live</Text>
          <Text style={styles.heroTitle}>{"You're on the waitlist"}</Text>
          <View style={styles.positionRow}>
            <Text style={styles.city}>In {profile?.city ?? 'your city'}</Text>
            {review.waitlistPosition !== null && <Text style={styles.position}>#{review.waitlistPosition}</Text>}
          </View>
        </View>

        <RetakeCard review={review} />

        <InfoNote>At most 3 boys per girl, so everyone gets a real chance.</InfoNote>

        <View style={styles.card}>
          <ReviewList
            items={[
              { label: 'Live selfie', status: review.selfie, statusText: statusLabel(review.selfie) },
              { label: 'Voice intro', status: review.voice, statusText: statusLabel(review.voice) },
              { label: 'Video intro', status: review.video, statusText: statusLabel(review.video) },
            ]}
          />
        </View>

        <View style={styles.note}>
          <Icon name="bell" size={18} color={colors.textSecondary} />
          <AppText variant="caption" color="textSecondary" style={styles.noteText}>
            {"You'll get a notification as soon as you're in. Pull down to check now."}
          </AppText>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Sign out" variant="text" size={48} onPress={signOut} style={styles.center} />
        <Button label="Delete account" variant="text" size={44} textColor={colors.danger} onPress={() => router.push('/delete-account')} style={styles.center} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  content: { paddingHorizontal: space.screenX, paddingTop: space.xxl, gap: 14 },
  hero: { backgroundColor: colors.primary, borderRadius: 24, padding: 22, gap: 6 },
  heroLabel: { fontFamily: fontFamily.body600, fontSize: 14, color: colors.purpleTint },
  heroTitle: { fontFamily: fontFamily.display700, fontSize: 36, lineHeight: 38, color: colors.surface },
  positionRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 10 },
  city: { fontFamily: fontFamily.body600, fontSize: 16, color: colors.surface },
  position: { fontFamily: fontFamily.display800, fontSize: 64, lineHeight: 68, color: colors.accent, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 16 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteText: { flex: 1, fontSize: 14 },
  footer: { paddingHorizontal: space.screenX, paddingBottom: space.sm },
  center: { alignSelf: 'center' },
});
