import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, BottomSheet, Button, CardSkeleton, Chip, CoinPill, Icon, IconButton, InfoNote, TrustBadge } from '@/components';
import { statusLabel, useReviewStatus } from '@/hooks/use-review-status';
import { useWelcomeToast } from '@/hooks/use-welcome-toast';
import { api, type BoyCard, type DiscoverStatus } from '@/lib/api';
import { CITIES, errorMessage, LANGUAGES } from '@/lib/onboarding';
import { useAuth } from '@/providers/AuthProvider';
import { BoyCardView } from '@/screens/discover/BoyCardView';
import { RetakeCard } from '@/screens/RetakeCard';
import { useFriendRequest } from '@/screens/discover/use-friend-request';
import { colors, fontFamily, space } from '@/theme';

// Design: "10 Discover feed", "11 Filters · sheet", "S1 Empty feed", "S7 Girl verification pending", "S14 Loading".

const PURPOSES = [
  { key: 'trip', label: 'Trip partner' },
  { key: 'gym', label: 'Gym buddy' },
  { key: 'new_city', label: 'Friends in a new city' },
  { key: 'chatting', label: 'Just chatting' },
] as const;
const QUICK = PURPOSES.filter((p) => p.key !== 'new_city');

type Filters = { purpose: string | null; city: string | null; trustedOnly: boolean; languages: string[] };
const NO_FILTERS: Filters = { purpose: null, city: null, trustedOnly: false, languages: [] };

export default function Discover() {
  const router = useRouter();
  const { profile } = useAuth();
  const { review, refresh: refreshReview } = useReviewStatus();
  useWelcomeToast();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const [feed, setFeed] = useState<BoyCard[] | null>(null);
  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (f: Filters) => {
    try {
      const [cards, st] = await Promise.all([api.discoverFeed(f), api.discoverStatus()]);
      setFeed(cards);
      setStatus(st);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
      setFeed((old) => old ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(filters);
    }, [load, filters]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(filters), refreshReview()]);
    setRefreshing(false);
  };

  const request = useFriendRequest(() => load(filters));
  const verified = status?.verified ?? profile?.verification_status === 'approved';
  const left = status ? Math.max(0, status.requests_per_day - status.requests_today) : null;

  const subtitle = !verified
    ? 'You can send requests after verification'
    : left === null
      ? ' '
      : `${left} ${left === 1 ? 'request' : 'requests'} left today`;

  const header = (
    <View>
      <View style={styles.header}>
        <View style={styles.titles}>
          <AppText style={styles.title}>Discover</AppText>
          <AppText variant="bodyStrong" color="textSecondary" style={styles.subtitle}>
            {subtitle}
          </AppText>
        </View>
        <CoinPill amount={status?.coins ?? 0} onPress={() => router.push('/coins')} />
        <IconButton icon="filter" accessibilityLabel="Filters" size={48} onPress={() => setSheet(true)} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
        <Chip label="All" selected={!filters.purpose} onPress={() => setFilters((f) => ({ ...f, purpose: null }))} />
        {QUICK.map((p) => (
          <Chip key={p.key} label={p.label} selected={filters.purpose === p.key} onPress={() => setFilters((f) => ({ ...f, purpose: p.key }))} />
        ))}
      </ScrollView>

      {review.selfie === 'rejected' && (
        <View style={styles.retake}>
          <RetakeCard review={review} />
        </View>
      )}
      {!verified && review.selfie !== 'rejected' && (
        <View style={styles.pending}>
          <View style={styles.pendingHead}>
            <Icon name="clock" size={22} color={colors.accent} />
            <Text style={styles.pendingTitle}>Verification in progress</Text>
          </View>
          <Text style={styles.pendingBody}>Usually takes about 2 hours. Meanwhile you can browse and listen to voice intros.</Text>
          <View style={styles.pendingItem}>
            <Icon name="check" size={18} color={colors.accent} strokeWidth={2.2} />
            <Text style={styles.pendingText}>Live selfie</Text>
          </View>
          <View style={styles.pendingItem}>
            <Icon name="clock" size={18} color={colors.accent} />
            <Text style={styles.pendingText}>Video selfie {statusLabel(review.selfie).toLowerCase()}</Text>
          </View>
        </View>
      )}

      <InfoNote icon="shield" tone="green" style={styles.note}>
        No boy can message first here, or have more than 3 new friendships at once.
      </InfoNote>
      {error && (
        <AppText variant="bodyStrong" color="danger" style={styles.error}>
          {error}
        </AppText>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <FlatList
        data={feed ?? []}
        keyExtractor={(b) => b.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        renderItem={({ item, index }) => (
          <BoyCardView
            boy={item}
            index={index}
            canAct={verified}
            busy={request.busyId === item.id}
            onOpen={() => router.push({ pathname: '/(girl)/boy/[id]', params: { id: item.id } })}
            onQuestion={() =>
              router.push({ pathname: '/(girl)/ask/[id]', params: { id: item.id, name: item.first_name ?? '', blur: item.blur_path ?? '' } })
            }
            onRequest={() => request.send(item.id, item.first_name ?? 'He')}
          />
        )}
        ListEmptyComponent={
          feed === null ? (
            <View style={styles.skeletons}>
              <CardSkeleton />
              <CardSkeleton />
            </View>
          ) : error ? (
            <View style={styles.retry}>
              <Button label="Try again" variant="tint" size={48} onPress={() => load(filters)} style={styles.centerButton} />
            </View>
          ) : (
            <EmptyFeed onChange={() => setSheet(true)} />
          )
        }
      />

      <FiltersSheet
        visible={sheet}
        initial={filters}
        premium={status?.premium ?? false}
        onClose={() => setSheet(false)}
        onApply={(f) => {
          setSheet(false);
          setFeed(null);
          setFilters(f);
        }}
        onPremium={() => {
          setSheet(false);
          router.push('/plan');
        }}
      />
    </SafeAreaView>
  );
}

function EmptyFeed({ onChange }: { onChange: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name="compass" size={40} color={colors.primary} />
      </View>
      <AppText style={styles.emptyTitle}>{"That's all for today. New people tomorrow."}</AppText>
      <AppText color="textSecondary" style={styles.center}>
        Loosen your filters to see more people.
      </AppText>
      <Button label="Change filters" variant="tint" size={48} onPress={onChange} style={styles.centerButton} />
    </View>
  );
}

type FiltersSheetProps = {
  visible: boolean;
  initial: Filters;
  premium: boolean;
  onClose: () => void;
  onApply: (f: Filters) => void;
  onPremium: () => void;
};

function FiltersSheet({ visible, initial, premium, onClose, onApply, onPremium }: FiltersSheetProps) {
  const [draft, setDraft] = useState<Filters>(initial);
  const [shownFor, setShownFor] = useState(visible);
  // Reset the draft each time the sheet opens.
  if (visible !== shownFor) {
    setShownFor(visible);
    if (visible) setDraft(initial);
  }
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filters" closeButton scroll>
      <View style={styles.sheetBody}>
        <Text style={styles.groupTitle}>Purpose</Text>
        <View style={styles.chips}>
          {PURPOSES.map((p) => (
            <Chip
              key={p.key}
              label={p.label}
              selected={draft.purpose === p.key}
              onPress={() => setDraft((d) => ({ ...d, purpose: d.purpose === p.key ? null : p.key }))}
            />
          ))}
        </View>
        <Text style={styles.groupTitle}>Area</Text>
        <View style={styles.chips}>
          {CITIES.map((c) => (
            <Chip key={c} label={c} selected={draft.city === c} onPress={() => setDraft((d) => ({ ...d, city: d.city === c ? null : c }))} />
          ))}
        </View>
        <Text style={styles.groupTitle}>Language</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.key}
              label={l.label}
              selected={draft.languages.includes(l.key)}
              onPress={() =>
                setDraft((d) => ({
                  ...d,
                  languages: d.languages.includes(l.key) ? d.languages.filter((k) => k !== l.key) : [...d.languages, l.key],
                }))
              }
            />
          ))}
        </View>
        <Pressable
          accessibilityRole={premium ? 'switch' : 'button'}
          accessibilityState={premium ? { checked: draft.trustedOnly } : undefined}
          onPress={() => (premium ? setDraft((d) => ({ ...d, trustedOnly: !d.trustedOnly })) : onPremium())}
          style={[styles.trusted, premium && draft.trustedOnly && styles.trustedOn]}>
          <Icon name={premium ? (draft.trustedOnly ? 'check' : 'shield') : 'lock'} size={20} color={colors.textSecondary} />
          <Text style={styles.trustedText}>Only trusted boys</Text>
          <TrustBadge kind="premium" />
        </Pressable>
        <View style={styles.sheetButtons}>
          <Button label="Clear" variant="tint" onPress={() => setDraft(NO_FILTERS)} style={styles.clear} />
          <Button label="Apply filters" onPress={() => onApply(draft)} style={styles.apply} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  list: { paddingHorizontal: space.screenX, paddingBottom: space.xxl },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: space.sm },
  titles: { flex: 1, gap: 2 },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36 },
  subtitle: { fontSize: 14 },
  quick: { gap: 8, paddingTop: 14 },
  pending: { backgroundColor: colors.primary, borderRadius: 24, padding: 18, gap: 10, marginTop: 14 },
  pendingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingTitle: { fontFamily: fontFamily.body700, fontSize: 17, color: colors.surface },
  pendingBody: { fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 21, color: colors.purpleTint },
  pendingItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pendingText: { fontFamily: fontFamily.body400, fontSize: 14, color: colors.surface },
  retake: { marginTop: 14 },
  note: { marginTop: 14, marginBottom: 14, paddingVertical: 12, paddingHorizontal: 14 },
  error: { marginBottom: 12 },
  gap: { height: 14 },
  skeletons: { gap: 14 },
  retry: { paddingTop: 48 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 12 },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fontFamily.display700, fontSize: 24, lineHeight: 29, textAlign: 'center' },
  center: { textAlign: 'center' },
  centerButton: { alignSelf: 'center', marginTop: 8 },
  sheetBody: { gap: 12 },
  groupTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  trusted: {
    minHeight: 60,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.ground,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trustedOn: { borderColor: colors.primary, backgroundColor: colors.purpleTint },
  trustedText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 15, color: colors.ink },
  sheetButtons: { flexDirection: 'row', gap: 8, marginTop: 6 },
  clear: { flex: 1, alignSelf: 'auto' },
  apply: { flex: 1.4, alignSelf: 'auto' },
});
