import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AppText,
  BlurPhoto,
  BottomSheet,
  Button,
  CardSkeleton,
  CoinDot,
  CoinPill,
  DevMenuLink,
  Icon,
  InfoNote,
  ReviewList,
} from '@/components';
import { statusLabel, useReviewStatus } from '@/hooks/use-review-status';
import { useWelcomeToast } from '@/hooks/use-welcome-toast';
import { api, type Inbox, type InboxItem } from '@/lib/api';
import { errorCode, errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { placeLine } from '@/screens/discover/BoyCardView';
import { RetakeCard } from '@/screens/RetakeCard';
import { colors, fontFamily, space } from '@/theme';

// Design: "28 Requests", "28b Decline · sheet", "30 Boost · sheet", "S3 Not enough coins",
// "S4 Boy slots full", "S8 Boy review pending".

const BOOST_COST = 40;
const UNDO_MS = 5000;

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export default function BoyRequests() {
  const router = useRouter();
  const toast = useToast();
  // My profile's Boost row opens this tab with ?boost=1 (frame 34 → sheet 30).
  const { boost: boostParam } = useLocalSearchParams<{ boost?: string }>();
  const { review, refresh: refreshReview } = useReviewStatus();
  useWelcomeToast();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [declining, setDeclining] = useState<InboxItem | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [boostSheet, setBoostSheet] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lowCoins, setLowCoins] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const pendingDeclines = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const load = useCallback(async () => {
    try {
      setInbox(await api.boyInbox());
      setLoadError(null);
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), refreshReview()]);
    setRefreshing(false);
  };

  // 28b: hide now, decline after 5 seconds unless undone.
  const decline = (item: InboxItem) => {
    setDeclining(null);
    setHidden((h) => new Set(h).add(item.id));
    const timer = setTimeout(async () => {
      pendingDeclines.current.delete(item.id);
      try {
        if (item.type === 'question') await api.declineQuestion(item.id);
        else await api.respondFriendRequest(item.id, false);
      } catch (e) {
        toast(errorMessage(e));
      }
      load();
    }, UNDO_MS);
    pendingDeclines.current.set(item.id, timer);
    toast('Declined', {
      actionLabel: 'Undo',
      duration: UNDO_MS,
      onAction: () => {
        clearTimeout(pendingDeclines.current.get(item.id));
        pendingDeclines.current.delete(item.id);
        setHidden((h) => {
          const next = new Set(h);
          next.delete(item.id);
          return next;
        });
        toast('Restored');
      },
    });
  };

  const accept = async (item: InboxItem) => {
    setBusy(item.id);
    try {
      const res = await api.respondFriendRequest(item.id, true);
      if (res.friendship_id) router.push({ pathname: '/chat/[id]', params: { id: res.friendship_id } });
      load();
    } catch (e) {
      toast(errorMessage(e));
      load();
    } finally {
      setBusy(null);
    }
  };

  const boostOpen = boostSheet || boostParam === '1';
  const closeBoost = () => {
    setBoostSheet(false);
    if (boostParam) router.setParams({ boost: undefined });
  };

  const boost = async () => {
    setBusy('boost');
    try {
      await api.buyBoost();
      closeBoost();
      toast('Boost is on for 24 hours');
      load();
    } catch (e) {
      closeBoost();
      if (errorCode(e) === 'NOT_ENOUGH_COINS') setLowCoins(true);
      else toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const slotsFull = (inbox?.slots_used ?? 0) >= 3;
  const items = (inbox?.items ?? []).filter((i) => !hidden.has(i.id));
  const coins = inbox?.coins ?? 0;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <AppText style={styles.title}>Requests</AppText>
        <CoinPill amount={coins} onPress={() => router.push('/coins')} />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}>
        <RetakeCard review={review} />
        {!review.allApproved && (
          <View style={styles.card}>
            <View style={styles.reviewHead}>
              <View style={styles.reviewIcon}>
                <Icon name="clock" size={22} color={colors.primary} />
              </View>
              <AppText style={styles.reviewTitle}>Your profile is in review</AppText>
            </View>
            <AppText color="textSecondary">{"After review you'll appear in girls' feeds, usually within 24 hours."}</AppText>
            <View style={styles.reviewList}>
              <ReviewList
                items={[
                  { label: 'Live selfie', status: review.selfie, statusText: statusLabel(review.selfie) },
                  { label: 'Voice intro', status: review.voice, statusText: statusLabel(review.voice) },
                  { label: 'Video intro', status: review.video, statusText: statusLabel(review.video) },
                ]}
              />
            </View>
          </View>
        )}

        {review.allApproved && inbox && !slotsFull && (
          <Pressable accessibilityRole="button" onPress={() => setBoostSheet(true)} style={styles.boost}>
            <Icon name="bolt" size={20} color={colors.ink} />
            <Text style={styles.boostText}>
              {inbox.boost_until ? `Boosted until ${timeOf(inbox.boost_until)}` : 'Boost · show higher for 24 hours'}
            </Text>
            {!inbox.boost_until && (
              <View style={styles.boostPrice}>
                <CoinDot size={14} />
                <Text style={styles.boostPriceText}>{BOOST_COST} coins</Text>
              </View>
            )}
          </Pressable>
        )}

        {inbox && slotsFull && (
          <View style={styles.paused}>
            <Icon name="bolt" size={18} color={colors.textSecondary} />
            <Text style={styles.pausedText}>Boost paused</Text>
          </View>
        )}

        {inbox && (
          <View style={styles.slots}>
            <View style={styles.slotsHead}>
              <Text style={styles.slotsTitle}>{slotsFull ? 'Your slots are full' : 'New friendship slots'}</Text>
              <Text style={styles.slotsCount}>
                {inbox.slots_used} / 3 <Text style={styles.filled}>filled</Text>
              </Text>
            </View>
            <View style={styles.slotBar}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.slotSeg, i < inbox.slots_used && styles.slotOn]} />
              ))}
            </View>
            <AppText variant="caption" color="textSecondary">
              {slotsFull
                ? "You're hidden from all feeds right now. When a friendship reaches Level 3 or ends, you'll show up again."
                : "Only 3 new friendships (Level 1–2) at a time. When slots are full, you're hidden from feeds."}
            </AppText>
            {slotsFull && (
              <View style={styles.slotList}>
                <Text style={styles.slotHeading}>Your new friendships</Text>
                {inbox.slot_friendships.map((f) => (
                  <Pressable
                    key={f.friendship_id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/chat/[id]', params: { id: f.friendship_id } })}
                    style={styles.slotRow}>
                    <BlurPhoto blurPath={f.girl.blur_path} size={40} radius={20} long />
                    <Text style={styles.slotName}>{f.girl.first_name}</Text>
                    <AppText variant="caption" color="textSecondary">
                      Level {f.level} · {f.level === 1 ? `${Math.max(0, 3 - f.active_days)} more days` : 'Waiting for reveal'}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}

        {inbox && inbox.views_today > 0 && (
          <View style={styles.views}>
            <Icon name="eye" size={18} color={colors.primary} />
            <Text style={styles.viewsText}>
              {inbox.views_today} {inbox.views_today === 1 ? 'girl' : 'girls'} viewed your profile today
            </Text>
          </View>
        )}

        {!inbox && !loadError && (
          <View style={styles.list}>
            <CardSkeleton />
          </View>
        )}
        {!inbox && loadError && (
          <View style={styles.loadError}>
            <AppText color="textSecondary">{loadError}</AppText>
            <Button label="Try again" variant="secondary" size={48} onPress={load} />
          </View>
        )}

        <View style={styles.list}>
          {items.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.itemHead}>
                <BlurPhoto blurPath={item.girl.blur_path} size={52} radius={26} long tone={4} />
                <View style={styles.flex}>
                  <Text style={styles.girlName}>
                    {item.girl.first_name}, {item.girl.age}
                  </Text>
                  <AppText variant="caption" color="textSecondary">
                    {placeLine(item.girl.area, item.girl.city)}
                  </AppText>
                </View>
                <View style={[styles.kind, item.type === 'request' && styles.kindRequest]}>
                  <Text style={[styles.kindText, item.type === 'request' && styles.kindRequestText]}>
                    {item.type === 'question' ? 'Question' : 'Friend request'}
                  </Text>
                </View>
              </View>
              {item.type === 'question' && <Text style={styles.question}>{`"${item.text}"`}</Text>}
              <View style={styles.actions}>
                {item.type === 'question' ? (
                  <Button
                    label="Reply by voice"
                    icon="mic"
                    size={48}
                    style={styles.primaryAction}
                    onPress={() =>
                      router.push({
                        pathname: '/(boy)/reply/[id]',
                        params: { id: item.id, name: item.girl.first_name ?? '', text: item.text, blur: item.girl.blur_path ?? '' },
                      })
                    }
                  />
                ) : (
                  <Button
                    label={busy === item.id ? 'Accepting…' : 'Accept'}
                    size={48}
                    disabled={busy === item.id || slotsFull}
                    style={styles.primaryAction}
                    onPress={() => accept(item)}
                  />
                )}
                <Button label="Decline" variant="tint" size={48} style={styles.secondaryAction} onPress={() => setDeclining(item)} />
              </View>
            </View>
          ))}
          {inbox && items.length === 0 && (
            <InfoNote icon="shield">Girls make the first move here. Requests and questions will show up here.</InfoNote>
          )}
        </View>
        {__DEV__ && <DevMenuLink />}
      </ScrollView>

      <BottomSheet visible={declining !== null} onClose={() => setDeclining(null)} title="Decline this request?">
        <AppText color="textSecondary" style={styles.sheetText}>
          {"She won't be told why. You can undo for the next 5 seconds."}
        </AppText>
        <View style={styles.sheetButtons}>
          <Button label="Yes, decline" onPress={() => declining && decline(declining)} />
          <Button label="Go back" variant="text" size={48} onPress={() => setDeclining(null)} style={styles.stretch} />
        </View>
      </BottomSheet>

      <BottomSheet visible={boostOpen} onClose={closeBoost} title="Boost">
        <AppText color="textSecondary">Show higher in feeds for 24 hours</AppText>
        <View style={styles.priceRow}>
          <View style={styles.priceLeft}>
            <CoinDot size={18} />
            <Text style={styles.priceText}>{BOOST_COST} coins</Text>
          </View>
          <AppText variant="caption" color="textSecondary">
            You have {coins}
          </AppText>
        </View>
        {['Boost gives no badge or rank.', 'Boost pauses when your slots are full and resumes later.', 'Girls still make the first move.'].map((t) => (
          <View key={t} style={styles.boostNote}>
            <Icon name="check" size={18} color={colors.positive} />
            <AppText variant="body" style={styles.flex}>
              {t}
            </AppText>
          </View>
        ))}
        <View style={styles.sheetButtons}>
          <Button label={busy === 'boost' ? 'Boosting…' : `Boost for ${BOOST_COST} coins`} disabled={busy === 'boost'} onPress={boost} />
          <Button label="Not now" variant="text" size={48} onPress={closeBoost} style={styles.stretch} />
        </View>
      </BottomSheet>

      <BottomSheet visible={lowCoins} onClose={() => setLowCoins(false)} title="Not enough coins">
        <AppText color="textSecondary">
          Boost costs {BOOST_COST} coins. You have {coins}, so you need {Math.max(0, BOOST_COST - coins)} more.
        </AppText>
        <View style={styles.priceRow}>
          <Text style={styles.priceText}>Boost · 24 hours</Text>
          <View style={styles.priceLeft}>
            <CoinDot size={18} />
            <Text style={styles.priceText}>{BOOST_COST}</Text>
          </View>
        </View>
        <View style={styles.sheetButtons}>
          <Button
            label="Buy coins"
            onPress={() => {
              setLowCoins(false);
              router.push({ pathname: '/coins', params: { need: String(BOOST_COST - coins) } });
            }}
          />
          <Button label="Not now" variant="text" size={48} onPress={() => setLowCoins(false)} style={styles.stretch} />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.screenX, paddingTop: space.sm },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36 },
  content: { paddingHorizontal: space.screenX, paddingTop: 14, paddingBottom: space.xxl, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 16, gap: 12 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reviewIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  reviewTitle: { fontFamily: fontFamily.body700, fontSize: 17 },
  reviewList: { borderTopWidth: 1, borderTopColor: colors.line },
  boost: { height: 52, borderRadius: 16, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 12 },
  boostText: { flex: 1, fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  boostPrice: {
    height: 26,
    paddingLeft: 6,
    paddingRight: 10,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  boostPriceText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.ink },
  paused: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: colors.lockedTile, borderRadius: 13, height: 26, paddingHorizontal: 10 },
  pausedText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.textSecondary },
  slots: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  slotsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  slotsTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  slotsCount: { fontFamily: fontFamily.display700, fontSize: 20, color: colors.ink },
  filled: { fontFamily: fontFamily.body600, fontSize: 14, color: colors.textSecondary },
  slotBar: { flexDirection: 'row', gap: 6 },
  slotSeg: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.line },
  slotOn: { backgroundColor: colors.primary },
  slotList: { gap: 10, marginTop: 4 },
  slotHeading: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.ink },
  loadError: { alignItems: 'flex-start', gap: 12, paddingVertical: 8 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slotName: { flex: 1, fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  views: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  viewsText: { fontFamily: fontFamily.body600, fontSize: 14, color: colors.ink },
  list: { gap: 12 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
  girlName: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  kind: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.purpleTint, justifyContent: 'center' },
  kindRequest: { backgroundColor: colors.positiveTint },
  kindText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.primary },
  kindRequestText: { color: colors.positive },
  question: {
    backgroundColor: colors.ground,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: fontFamily.display600,
    fontSize: 18,
    lineHeight: 23,
    color: colors.ink,
  },
  actions: { flexDirection: 'row', gap: 8 },
  primaryAction: { flex: 1.5, alignSelf: 'auto', paddingHorizontal: 8 },
  secondaryAction: { flex: 1, alignSelf: 'auto', paddingHorizontal: 8 },
  sheetText: { marginBottom: space.lg },
  sheetButtons: { gap: space.xs, marginTop: space.lg },
  stretch: { alignSelf: 'stretch' },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.ground,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginVertical: space.md,
  },
  priceLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceText: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  boostNote: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
});
