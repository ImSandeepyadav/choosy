import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, CoinDot, DevMenuLink, Icon, Portrait, Toggle, TrustBadge, type IconName } from '@/components';
import { api, type ProfileStats, type Wallet } from '@/lib/api';
import { signedUrls } from '@/lib/media';
import { ageOn, errorMessage } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { placeLine } from '@/screens/discover/BoyCardView';
import { colors, fontFamily, space } from '@/theme';

// Design: "17 My profile · girl" and "34 My profile · boy".

export function MyProfileScreen() {
  const router = useRouter();
  const toast = useToast();
  const { session, profile, signOut, refreshProfile } = useAuth();
  const boy = profile?.role === 'boy';
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [hasVideo, setHasVideo] = useState(false);
  const [paidUnlock, setPaidUnlock] = useState(profile?.allow_paid_unlock ?? true);

  useFocusEffect(
    useCallback(() => {
      api.wallet().then(setWallet).catch(() => {});
      api.myProfileStats().then(setStats).catch(() => {});
      if (!supabase || !session) return;
      supabase
        .from('profile_media')
        .select('kind, storage_path, position')
        .eq('user_id', session.user.id)
        .order('position')
        .then(async ({ data }) => {
          const first = data?.find((m) => m.kind === 'photo');
          setHasVideo(!!data?.some((m) => m.kind === 'video'));
          if (first) setPhoto((await signedUrls('profile-media', [first.storage_path]))[first.storage_path] ?? null);
        });
    }, [session]),
  );

  const togglePaid = async (value: boolean) => {
    setPaidUnlock(value);
    try {
      await api.setAllowPaidUnlock(value);
      refreshProfile();
    } catch (e) {
      setPaidUnlock(!value);
      toast(errorMessage(e));
    }
  };

  const age = profile?.birth_date ? ageOn(profile.birth_date) : null;
  const go = (href: Href) => () => router.push(href);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>My profile</AppText>
        <View style={styles.card}>
          <View style={styles.photo}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <Portrait tone={boy ? 0 : 2} long={!boy} size={84} radius={42} />
            )}
          </View>
          <View style={styles.flex}>
            <Text style={styles.name}>
              {profile?.first_name}
              {age ? `, ${age}` : ''}
            </Text>
            <AppText variant="caption" color="textSecondary" style={styles.place}>
              {placeLine(profile?.area ?? null, profile?.city ?? null)}
            </AppText>
            {boy ? (
              stats?.trusted ? (
                <TrustBadge kind="trusted" />
              ) : (
                profile?.verification_status === 'approved' && <TrustBadge kind="verified" />
              )
            ) : (
              <View style={styles.blurred}>
                <Icon name="eyeoff" size={16} color={colors.positive} />
                <AppText variant="label" color="positive">
                  Blurred for everyone
                </AppText>
              </View>
            )}
          </View>
          <Pressable accessibilityRole="button" onPress={go('/edit-profile')} style={styles.edit} hitSlop={6}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        {boy && stats && stats.girl_tags.length > 0 && (
          <View style={styles.tagsCard}>
            <AppText variant="label" color="textSecondary">
              What girls said
            </AppText>
            <Text style={styles.tags}>{stats.girl_tags.join(' · ')}</Text>
          </View>
        )}

        <View style={styles.list}>
          <Row onPress={go('/coins')} left={<CoinDot />} label="Choosy Coins" right={<Text style={styles.value}>{wallet?.balance ?? 0}</Text>} />
          {boy ? (
            <>
              <Row icon="mic" label="Re-record voice intro" onPress={go('/re-record/voice')} />
              <Row icon="video" label="Re-record video intro" onPress={go('/re-record/video')} />
              <View style={[styles.row, styles.divider, styles.toggleRow]}>
                <Icon name="image" size={20} color={colors.primary} />
                <Text style={[styles.rowLabel, styles.wrap]}>A girl can pay to see my photos and video</Text>
                <Toggle value={paidUnlock} onChange={togglePaid} accessibilityLabel="A girl can pay to see my photos and video" />
              </View>
              <Row
                icon="bolt"
                label="Boost"
                onPress={() => router.navigate({ pathname: '/(boy)/(tabs)/requests', params: { boost: '1' } })}
                right={
                  <View style={styles.inline}>
                    <CoinDot size={16} />
                    <Text style={styles.value}>40</Text>
                  </View>
                }
              />
              <Row icon="star" label="Choosy Plus" onPress={go('/plan')} right={<Pill text={wallet?.plus_until ? 'On' : '₹149'} />} />
            </>
          ) : (
            <>
              <Row icon="video" label="Profile video" onPress={go('/edit-profile')} right={<AppText variant="caption" color="textSecondary">{hasVideo ? 'Added' : 'Not added'}</AppText>} />
              <Row icon="bell" label="Notifications" onPress={() => Linking.openSettings()} />
              <Row icon="star" label="Premium" onPress={go('/plan')} right={<Pill text={wallet?.premium_until ? 'On' : '₹99'} />} />
            </>
          )}
          <Row icon="book" label="Safety tips" onPress={go('/safety')} />
          <Row icon="block" label="Blocked list" onPress={go('/blocked')} last={!profile?.is_admin} />
          {profile?.is_admin && <Row icon="shield" label="Review queue (team)" onPress={go('/admin')} last />}
        </View>

        <Pressable accessibilityRole="button" onPress={signOut} style={styles.logout}>
          <Icon name="logout" size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
        <View style={styles.legalRow}>
          <Pressable accessibilityRole="link" onPress={go('/legal/terms')} hitSlop={8}>
            <AppText variant="label" color="textSecondary">
              Terms
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={go('/legal/privacy')} hitSlop={8}>
            <AppText variant="label" color="textSecondary">
              Privacy
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={go('/delete-account')} hitSlop={8}>
            <AppText variant="label" color="danger">
              Delete account
            </AppText>
          </Pressable>
        </View>
        {__DEV__ && <DevMenuLink />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Pill({ text }: { text: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{text}</Text>
    </View>
  );
}

type RowProps = { icon?: IconName; left?: ReactNode; label: string; right?: ReactNode; onPress: () => void; last?: boolean };

function Row({ icon, left, label, right, onPress, last = false }: RowProps) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}>
      {left ?? (icon && <Icon name={icon} size={20} color={colors.primary} />)}
      <Text style={styles.rowLabel}>{label}</Text>
      {right}
      <Icon name="right" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  content: { paddingHorizontal: space.screenX, paddingTop: space.sm, paddingBottom: space.xxl, gap: 16 },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 16 },
  photo: { width: 84, height: 84, borderRadius: 42, overflow: 'hidden', backgroundColor: colors.lockedTile },
  flex: { flex: 1, gap: 4 },
  name: { fontFamily: fontFamily.display700, fontSize: 22, lineHeight: 26, color: colors.ink },
  place: { fontSize: 14 },
  blurred: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  edit: { height: 44, paddingHorizontal: 8, justifyContent: 'center' },
  editText: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.primary },
  tagsCard: { backgroundColor: colors.positiveTint, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  tags: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.positive },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, overflow: 'hidden' },
  row: { minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface },
  toggleRow: { minHeight: 72, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pressed: { backgroundColor: colors.ground },
  rowLabel: { flex: 1, fontFamily: fontFamily.body400, fontSize: 15, color: colors.ink },
  wrap: { lineHeight: 20 },
  value: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pill: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center' },
  pillText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.ink },
  logout: {
    minHeight: 56,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoutText: { fontFamily: fontFamily.body600, fontSize: 15, color: colors.danger },
  legalRow: { flexDirection: 'row', justifyContent: 'center', gap: 24, paddingVertical: 4 },
});
