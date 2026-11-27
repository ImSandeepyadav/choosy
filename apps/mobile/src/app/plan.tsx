import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Icon, IconButton, InfoNote, TrustBadge } from '@/components';
import { api, type ProfileStats, type Wallet } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { PaySheet } from '@/screens/PaySheet';
import { colors, fontFamily, space } from '@/theme';

// Design: "16 Premium" (girls) and "33 Plus" (boys), with 16b / 33b as test-mode purchase sheets.

const PREMIUM = [
  { label: '10 friend requests a day', now: 'now 5' },
  { label: '5 questions a day', now: 'now 1' },
  { label: 'All filters', now: null },
  { label: '"Trusted only" filter', now: null },
  { label: '50 coins every month', now: null },
];
const PLUS = [
  { label: 'One Boost every week', now: null },
  { label: 'Up to 3 voice intros on different questions', now: null },
  { label: 'Weekly report', now: null },
];

const until = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function PlanScreen() {
  const router = useRouter();
  const toast = useToast();
  const { profile } = useAuth();
  const boy = profile?.role === 'boy';
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      api.wallet().then(setWallet).catch(() => {});
      if (boy) api.myProfileStats().then(setStats).catch(() => {});
    }, [boy]),
  );

  const activeUntil = boy ? wallet?.plus_until : wallet?.premium_until;
  const name = boy ? 'Choosy Plus' : 'Choosy Premium';
  const price = boy ? '₹149' : '₹99';

  const subscribe = async () => {
    setBusy(true);
    try {
      setWallet(await api.testSubscribe(boy ? 'plus' : 'premium'));
      toast(boy ? 'Plus is on' : 'Premium is on · 50 coins added');
      setSheet(false);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const plus = !!wallet?.plus_until;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <TrustBadge kind="premium" label={name} />
          <Text style={styles.price}>
            {price} <Text style={styles.per}>/ month</Text>
          </Text>
          <Text style={styles.lead}>{boy ? 'Get your voice to more girls.' : 'Choose more, your way.'}</Text>
        </View>

        <View style={styles.card}>
          {(boy ? PLUS : PREMIUM).map((f, i, all) => (
            <View key={f.label} style={[styles.row, i < all.length - 1 && styles.divider]}>
              <Icon name="check" size={20} color={colors.positive} />
              <Text style={styles.rowText}>{f.label}</Text>
              {f.now && !activeUntil && <AppText variant="caption" color="textSecondary">{f.now}</AppText>}
            </View>
          ))}
        </View>

        {boy && (
          <View style={styles.report}>
            <AppText variant="label" color="textSecondary">
              {plus ? 'Your week' : 'Sample weekly report'}
            </AppText>
            <Text style={styles.reportLine}>
              <Text style={styles.reportNum}>{plus ? (stats?.views_7d ?? 0) : 42}</Text> girls viewed your profile
            </Text>
            <Text style={styles.reportLine}>
              <Text style={styles.reportNum}>{plus ? (stats?.plays_7d ?? 0) : 18}</Text> girls heard your voice
            </Text>
            <Text style={styles.reportLine}>
              <Text style={styles.reportNum}>{plus ? (stats?.requests_7d ?? 0) : 3}</Text> girls sent a request
            </Text>
            <AppText variant="caption" color="textSecondary">
              {"Counts only. No girl's name is ever shown."}
            </AppText>
          </View>
        )}

        <InfoNote>
          {boy
            ? "Plus doesn't get you requests or badges. The girl always makes the first move."
            : "Levels, badges and tags can't be bought with Premium."}
        </InfoNote>
      </ScrollView>
      <View style={styles.footer}>
        {activeUntil ? (
          <AppText variant="bodyStrong" color="positive" style={styles.center}>
            {name} is on until {until(activeUntil)}
          </AppText>
        ) : (
          <Button label={`Get ${boy ? 'Plus' : 'Premium'} for ${price}`} disabled={!wallet?.test_payments} onPress={() => setSheet(true)} />
        )}
        <AppText variant="caption" color="textSecondary" style={styles.center}>
          {wallet?.test_payments ? 'Test mode: no money is charged. Cancel anytime.' : 'Paid through Google Play. Cancel anytime.'}
        </AppText>
      </View>
      <PaySheet
        visible={sheet}
        title={name}
        subtitle="Choosy · renews monthly"
        price={`${price}.00`}
        busy={busy}
        onConfirm={subscribe}
        onClose={() => setSheet(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { paddingHorizontal: space.screenX, paddingTop: space.sm },
  content: { paddingHorizontal: space.screenX, paddingTop: 16, paddingBottom: space.xl, gap: 18 },
  hero: { backgroundColor: colors.primary, borderRadius: 24, padding: 22, gap: 8 },
  price: { fontFamily: fontFamily.display800, fontSize: 56, lineHeight: 60, color: colors.surface },
  per: { fontFamily: fontFamily.display600, fontSize: 22 },
  lead: { fontFamily: fontFamily.body400, fontSize: 15, color: colors.purpleTint },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, paddingVertical: 6, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowText: { flex: 1, fontFamily: fontFamily.body400, fontSize: 15, color: colors.ink },
  report: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 6 },
  reportLine: { fontFamily: fontFamily.body400, fontSize: 15, color: colors.ink },
  reportNum: { fontFamily: fontFamily.display700, fontSize: 18 },
  footer: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: space.sm, gap: 10 },
  center: { textAlign: 'center' },
});
