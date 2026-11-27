import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, BlurPhoto, Button, Icon, IconButton, RemoteVoice, Skeleton, Tag, TrustBadge } from '@/components';
import { api, type BoyProfile, type DiscoverStatus } from '@/lib/api';
import { errorMessage, goodForLabel } from '@/lib/onboarding';
import { placeLine } from '@/screens/discover/BoyCardView';
import { useFriendRequest } from '@/screens/discover/use-friend-request';
import { colors, fontFamily, space } from '@/theme';

// Design: "12 Boy profile". Opening it records a view for his counts.

export default function BoyProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [boy, setBoy] = useState<BoyProfile | null>(null);
  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useFriendRequest();

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.viewBoy(id), api.discoverStatus()])
      .then(([b, s]) => {
        if (cancelled) return;
        setBoy(b);
        setStatus(s);
      })
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(girl)/(tabs)/dhundo'));
  const left = status ? Math.max(0, status.requests_per_day - status.requests_today) : null;
  const sent = boy?.request_status === 'pending';

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <BlurPhoto blurPath={boy?.blur_path} size={420} radius={0} locked={false} />
          <SafeAreaView edges={['top']} style={styles.heroButtons}>
            <IconButton icon="back" accessibilityLabel="Back" tone="white" onPress={back} />
            {boy && (
              <IconButton
                icon="flag"
                accessibilityLabel="Report"
                tone="white"
                color={colors.danger}
                onPress={() =>
                  router.push({ pathname: '/report/[id]', params: { id: boy.id, name: boy.first_name ?? 'him', kind: 'profile' } })
                }
              />
            )}
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {error && <AppText color="danger">{error}</AppText>}
          {!boy && !error && (
            <View style={styles.loading}>
              <Skeleton width="60%" height={30} />
              <Skeleton width="40%" height={18} />
              <Skeleton height={150} radius={24} />
            </View>
          )}
          {boy && (
            <>
              <View style={styles.identity}>
                <Text style={styles.name}>
                  {boy.first_name}, {boy.age}
                </Text>
                <Text style={styles.place}>{placeLine(boy.area, boy.city)}</Text>
                <View style={styles.badges}>
                  {boy.trusted && <TrustBadge kind="trusted" />}
                  {boy.super_friend && <TrustBadge kind="super" />}
                  {!boy.trusted && boy.is_new && <TrustBadge kind="new" />}
                  {boy.selfie_verified && <TrustBadge kind="verified" />}
                </View>
              </View>

              {(boy.voices.length ? boy.voices : boy.voice ? [boy.voice] : []).map((v, i) => (
                <View key={v.path} style={styles.voiceCard}>
                  <Text style={styles.voiceLabel}>{i === 0 ? 'He answered this question' : 'He also answered'}</Text>
                  <Text style={styles.voiceQuestion}>{v.question}</Text>
                  <RemoteVoice
                    bucket="voice-intros"
                    path={v.path}
                    seconds={Math.round(v.duration_ms / 1000)}
                    seed={3 + i * 4}
                    large
                    dark
                    onFirstPlay={() => api.recordVoicePlay(boy.id).catch(() => {})}
                  />
                </View>
              ))}

              {boy.girl_tags.length > 0 && (
                <View style={styles.group}>
                  <Text style={styles.groupTitle}>What girls said</Text>
                  <View style={styles.tags}>
                    {boy.girl_tags.map((t) => (
                      <Tag key={t} label={t} />
                    ))}
                  </View>
                </View>
              )}

              {boy.good_for.length > 0 && (
                <View style={styles.group}>
                  <Text style={styles.groupTitle}>Good friend for</Text>
                  <View style={styles.tags}>
                    {boy.good_for.map((t) => (
                      <Tag key={t} label={goodForLabel(t)} variant="outline" />
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.lockRow}>
                <Icon name="lock" size={18} color={colors.textSecondary} />
                <AppText variant="body" color="textSecondary" style={styles.flex}>
                  Photos and video unlock after a chat starts
                </AppText>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {boy && (
        <View style={styles.footer}>
          <AppText variant="label" color="textSecondary" style={styles.center}>
            {!status?.verified
              ? 'You can send requests after verification'
              : sent
                ? 'Request sent. If he accepts, the chat opens.'
                : `${left} ${left === 1 ? 'request' : 'requests'} left today`}
          </AppText>
          <View style={styles.actions}>
            <Button
              label="Send a question"
              variant="tint"
              disabled={!status?.verified || boy.pending_question}
              onPress={() => router.push({ pathname: '/(girl)/ask/[id]', params: { id: boy.id, name: boy.first_name ?? '', blur: boy.blur_path ?? '' } })}
              style={styles.action}
            />
            <Button
              label={sent ? 'Request sent' : 'Friend request'}
              disabled={!status?.verified || sent || request.busyId === boy.id}
              onPress={() => request.send(boy.id, boy.first_name ?? 'He')}
              style={styles.action}
            />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  scroll: { paddingBottom: space.xl },
  hero: { height: 226, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lockedTile },
  heroButtons: { position: 'absolute', top: 0, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 },
  body: { paddingHorizontal: space.screenX, paddingTop: 14, gap: 14 },
  loading: { gap: 10 },
  identity: { gap: 6 },
  name: { fontFamily: fontFamily.display700, fontSize: 28, lineHeight: 31, color: colors.ink },
  place: { fontFamily: fontFamily.body400, fontSize: 15, color: colors.textSecondary },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  voiceCard: { backgroundColor: colors.primary, borderRadius: 24, padding: 18, gap: 14 },
  voiceLabel: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.purpleTint },
  voiceQuestion: { fontFamily: fontFamily.display700, fontSize: 21, lineHeight: 25, color: colors.surface },
  group: { gap: 8 },
  groupTitle: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, fontSize: 14 },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    paddingHorizontal: space.screenX,
    paddingBottom: space.sm,
    gap: 10,
  },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, alignSelf: 'auto', paddingHorizontal: 8 },
});
