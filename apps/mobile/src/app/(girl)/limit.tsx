import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppText, Button, CoinDot, Icon, Screen } from '@/components';
import { api, type DiscoverStatus } from '@/lib/api';
import { errorCode, errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "S2 Daily limit" (shown as a screen). One more request costs 10 coins.

export default function DailyLimitScreen() {
  const { boy, name } = useLocalSearchParams<{ boy: string; name: string }>();
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.discoverStatus().then(setStatus).catch(() => {});
  }, []);

  const perDay = status?.requests_per_day ?? 5;
  const coins = status?.coins ?? 0;

  const buyOne = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.sendFriendRequest(boy, true);
      toast(`10 coins spent · ${Math.max(0, coins - 10)} left`);
      router.replace({ pathname: '/(girl)/sent', params: { name, left: String(Math.max(0, res.requests_per_day - res.requests_today)) } });
    } catch (e) {
      if (errorCode(e) === 'NOT_ENOUGH_COINS') {
        router.push({ pathname: '/coins', params: { need: '10' } });
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.body}>
        <View style={styles.icon}>
          <Icon name="clock" size={28} color={colors.primary} />
        </View>
        <AppText style={styles.title}>{`You've used all ${perDay} requests today`}</AppText>
        <AppText color="textSecondary" style={styles.lead}>
          You get {perDay} more tomorrow morning. Or send one more now with coins.
        </AppText>
        <View style={styles.row}>
          <Text style={styles.rowText}>One more request</Text>
          <View style={styles.price}>
            <CoinDot size={16} />
            <Text style={styles.priceText}>10 · you have {coins}</Text>
          </View>
        </View>
        {error && <AppText color="danger">{error}</AppText>}
      </View>
      <View style={styles.footer}>
        <Button label={busy ? 'Sending…' : 'One more request for 10 coins'} disabled={busy} onPress={buyOne} />
        {!status?.premium && <Button label="See Premium · ₹99" variant="tint" onPress={() => router.push('/plan')} />}
        <Button label="Wait till tomorrow" variant="text" size={48} onPress={() => router.back()} style={styles.wait} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'flex-end', gap: 16, paddingBottom: space.lg },
  icon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamily.display700, fontSize: 26, lineHeight: 31 },
  lead: { fontSize: 15, lineHeight: 22 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowText: { fontFamily: fontFamily.body400, fontSize: 14, color: colors.ink },
  price: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceText: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.ink },
  footer: { gap: space.sm, paddingBottom: space.sm },
  wait: { alignSelf: 'stretch' },
});
