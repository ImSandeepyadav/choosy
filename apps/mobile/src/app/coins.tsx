import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, CoinDot, Icon, IconButton, Skeleton } from '@/components';
import { api, type Invite, type Wallet } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { PaySheet } from '@/screens/PaySheet';
import { colors, fontFamily, space } from '@/theme';

// Design: "15 Coins" (girl) and "34b Coins · boy", with "15b" as a test-mode purchase sheet.

const PACKS = [
  { key: 'c50', coins: 50, price: '₹49', bonus: null },
  { key: 'c110', coins: 110, price: '₹99', bonus: '10% bonus' },
  { key: 'c300', coins: 300, price: '₹249', bonus: '20% bonus' },
] as const;
type Pack = (typeof PACKS)[number];

const REASONS: Record<string, string> = {
  welcome: 'Welcome coins',
  purchase: 'Bought coins',
  premium_monthly: 'Premium monthly coins',
  invite: 'Invite bonus',
  unlock_media: 'Photos and video unlocked',
  extra_request: 'One more friend request',
  boost: 'Boost',
  refund: 'Refund',
  admin: 'From Choosy',
};
const REASON_NOTES: Record<string, string> = {
  welcome: 'Verification complete',
};

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function CoinsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { need } = useLocalSearchParams<{ need?: string }>();
  const { profile } = useAuth();
  const boy = profile?.role === 'boy';
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [code, setCode] = useState('');

  useFocusEffect(
    useCallback(() => {
      api.wallet().then(setWallet).catch((e) => toast(errorMessage(e)));
      api.myInvite().then(setInvite).catch(() => {});
    }, [toast]),
  );

  const balance = wallet?.balance ?? 0;
  const note = boy
    ? balance >= 40
      ? 'Enough for a Boost'
      : `${40 - balance} more needed for Boost`
    : balance >= 25
      ? wallet?.history.some((h) => h.reason === 'unlock_media')
        ? 'Enough for a photo unlock'
        : 'Enough for your first photo unlock'
      : `${25 - balance} more needed for a photo unlock`;

  const buy = async () => {
    if (!pack) return;
    setBusy(true);
    try {
      setWallet(await api.testBuyCoins(pack.key));
      toast(`${pack.coins} coins added`);
      setPack(null);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const share = () =>
    Share.share({
      message: `Join me on Choosy, the friendship app where the girl chooses. Voice first, then talk, then friendship.${
        invite ? ` Use my invite code ${invite.code} when you sign up, and we both get 50 coins once you're verified.` : ''
      }`,
    }).catch(() => {});

  const redeem = async () => {
    try {
      setInvite(await api.redeemInvite(code));
      setCode('');
      toast('Invite code added. You both get 50 coins once you are verified.');
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <Text style={styles.headerTitle}>Choosy Coins</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.balance}>
          <CoinDot size={52} />
          <View style={styles.flex}>
            <AppText variant="label" color="textSecondary">
              Your coins
            </AppText>
            {wallet ? <Text style={styles.amount}>{balance}</Text> : <Skeleton width={80} height={44} />}
            <AppText variant="caption" color="textSecondary">
              {need ? `You need ${need} coins for this.` : note}
            </AppText>
          </View>
        </View>

        <Text style={styles.groupTitle}>Buy coins</Text>
        <View style={styles.packs}>
          {PACKS.map((p) => (
            <Pressable
              key={p.key}
              accessibilityRole="button"
              accessibilityLabel={`${p.coins} coins, ${p.price}`}
              disabled={!wallet?.test_payments}
              onPress={() => setPack(p)}
              style={[styles.pack, p.bonus && styles.packBonus]}>
              <View style={[styles.bonus, p.bonus && styles.bonusOn]}>
                <Text style={styles.bonusText}>{p.bonus ?? ' '}</Text>
              </View>
              <CoinDot size={26} />
              <Text style={styles.packCoins}>{p.coins}</Text>
              <Text style={styles.packLabel}>coins</Text>
              <View style={styles.price}>
                <Text style={styles.priceText}>{p.price}</Text>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.invite}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Earn free coins</AppText>
            <AppText variant="caption" color="textSecondary">
              {"Invite a friend. You both get 50 coins once she's verified."}
            </AppText>
            {invite && (
              <Text style={styles.code} selectable>
                Your code {invite.code}
              </Text>
            )}
          </View>
          <Button label="Send invite" size={44} onPress={share} />
        </View>
        {invite?.can_redeem && (
          <View style={styles.redeem}>
            <TextInput
              accessibilityLabel="Have an invite code?"
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              placeholder="Have an invite code?"
              placeholderTextColor="#A39BB3"
              autoCapitalize="characters"
              maxLength={6}
              style={styles.codeInput}
            />
            <Button label="Apply" variant="tint" size={44} disabled={code.length < 6} onPress={redeem} />
          </View>
        )}
        {invite?.invited_by && (
          <AppText variant="caption" color="textSecondary">
            Invited by {invite.invited_by}
          </AppText>
        )}

        <Text style={styles.groupTitle}>History</Text>
        {wallet && wallet.history.length === 0 && (
          <AppText color="textSecondary" variant="caption">
            No coins yet. Welcome coins arrive once your verification is complete.
          </AppText>
        )}
        {wallet?.history.map((h, i) => (
          <View key={`${h.created_at}-${i}`} style={styles.history}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" style={styles.historyTitle}>
                {REASONS[h.reason] ?? h.reason}
              </AppText>
              <AppText variant="small" color="textSecondary" style={styles.regular}>
                {[REASON_NOTES[h.reason], when(h.created_at)].filter(Boolean).join(' · ')}
              </AppText>
            </View>
            <Text style={[styles.delta, { color: h.delta > 0 ? colors.positive : colors.ink }]}>
              {h.delta > 0 ? `+${h.delta}` : h.delta}
            </Text>
          </View>
        ))}

        <View style={styles.rule}>
          <Icon name="info" size={16} color={colors.textSecondary} />
          <AppText variant="caption" color="textSecondary" style={styles.flex}>
            {"Coins can only be spent on Choosy features. They can't be sent to anyone or cashed out."}
          </AppText>
        </View>
      </ScrollView>

      <PaySheet
        visible={pack !== null}
        coinItem
        title={pack ? `${pack.coins} Choosy Coins` : ''}
        subtitle={pack ? `Choosy · one-time${pack.bonus ? ` · ${pack.bonus}` : ''}` : ''}
        price={pack ? `${pack.price}.00` : ''}
        busy={busy}
        onConfirm={buy}
        onClose={() => setPack(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.screenX, paddingTop: space.sm },
  headerTitle: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  content: { paddingHorizontal: space.screenX, paddingTop: 14, paddingBottom: space.xxl, gap: 14 },
  balance: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  flex: { flex: 1, gap: 2 },
  amount: { fontFamily: fontFamily.display800, fontSize: 44, lineHeight: 48, color: colors.ink },
  groupTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  packs: { flexDirection: 'row', gap: 8 },
  pack: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
  },
  packBonus: { borderColor: colors.primary },
  bonus: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center' },
  bonusOn: { backgroundColor: colors.accent },
  bonusText: { fontFamily: fontFamily.body700, fontSize: 11, color: colors.ink },
  packCoins: { fontFamily: fontFamily.display800, fontSize: 26, lineHeight: 28, color: colors.ink },
  packLabel: { fontFamily: fontFamily.body400, fontSize: 12, color: colors.textSecondary, marginTop: -4 },
  price: { alignSelf: 'stretch', height: 36, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  priceText: { fontFamily: fontFamily.body600, fontSize: 14, color: colors.surface },
  invite: { backgroundColor: colors.purpleTint, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  code: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.primary, marginTop: 6, letterSpacing: 1 },
  redeem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeInput: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: fontFamily.body600,
    fontSize: 15,
    letterSpacing: 2,
    color: colors.ink,
  },
  history: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyTitle: { fontSize: 14 },
  regular: { fontFamily: fontFamily.body400 },
  delta: { fontFamily: fontFamily.body700, fontSize: 15 },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
});
