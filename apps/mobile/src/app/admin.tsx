import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, IconButton, RemoteVoice, TrustBadge } from '@/components';
import { useSignedUrl } from '@/hooks/use-signed-url';
import { api, type AdminCity, type AdminQueueItem, type AdminReport } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { VideoPreviewStage } from '@/screens/onboarding/VideoCapture';
import { colors, fontFamily, space } from '@/theme';

// Module 7: review queue, reports and waitlist for profiles with is_admin = true (D-015).
// Every action is checked again in the database (require_admin).

type Tab = 'review' | 'reports' | 'waitlist';
const REASONS: Record<string, string> = {
  contact: 'Asking for a number or Insta ID',
  abuse: 'Inappropriate or abusive talk',
  fake: 'Fake profile',
  money: 'Asking for money, coins or gifts',
  other: 'Something else',
};

export default function AdminScreen() {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('review');
  const [queue, setQueue] = useState<AdminQueueItem[] | null>(null);
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const [cities, setCities] = useState<AdminCity[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api.adminQueue().then(setQueue).catch((e) => toast(errorMessage(e)));
    api.adminReports().then(setReports).catch(() => {});
    api.adminWaitlist().then(setCities).catch(() => {});
  }, [toast]);
  useFocusEffect(load);

  const act = async (key: string, action: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await action();
      toast(done);
      load();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <Text style={styles.headerTitle}>Choosy team</Text>
      </View>
      <View style={styles.tabs}>
        {(
          [
            ['review', `Review (${queue?.length ?? 0})`],
            ['reports', `Reports (${reports?.length ?? 0})`],
            ['waitlist', 'Waitlist'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabOn]}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'review' &&
          (queue?.length === 0 ? (
            <AppText color="textSecondary">Nothing to review.</AppText>
          ) : (
            queue?.map((q) => (
              <View key={q.user_id} style={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.name}>
                    {q.first_name}, {q.age}
                  </Text>
                  <TrustBadge kind={q.role === 'girl' ? 'new' : 'premium'} label={q.role === 'girl' ? 'Girl' : 'Boy'} />
                </View>
                <AppText variant="caption" color="textSecondary">
                  {[q.area, q.city].filter(Boolean).join(', ')} · verification {q.verification_status}
                  {q.role === 'boy' ? ` · waitlist ${q.waitlist_status}` : ''}
                </AppText>
                {q.returning && (
                  <AppText variant="caption" color="danger">
                    {q.returning === 'banned'
                      ? 'This email belonged to a banned account that was deleted.'
                      : 'This email belonged to an account deleted while it had open reports. Hidden from Discover until you approve.'}
                  </AppText>
                )}
                <View style={styles.mediaRow}>
                  <AdminImage bucket="verification" path={q.selfie_path} label="Live selfie" />
                  {q.photos.slice(0, 3).map((p) => (
                    <AdminImage key={p} bucket="profile-media" path={p} label="Photo" />
                  ))}
                </View>
                {q.video_selfie_path && <AdminVideo bucket="verification" path={q.video_selfie_path} label="Video selfie" />}
                {q.voice && (
                  <View style={styles.voice}>
                    <AppText variant="label" color="textSecondary">
                      Voice intro · {q.voice.question}
                    </AppText>
                    <RemoteVoice bucket="voice-intros" path={q.voice.path} />
                  </View>
                )}
                {q.video && <AdminVideo bucket="profile-media" path={q.video.path} label="Video intro" />}
                <View style={styles.buttons}>
                  <Button
                    label="Approve"
                    size={48}
                    disabled={busy === q.user_id}
                    onPress={() => act(q.user_id, () => api.adminReview(q.user_id, true), `${q.first_name} approved`)}
                    style={styles.flexButton}
                  />
                  <Button
                    label="Reject"
                    variant="danger"
                    size={48}
                    disabled={busy === q.user_id}
                    onPress={() => act(q.user_id, () => api.adminReview(q.user_id, false, 'Did not meet the guidelines'), `${q.first_name} rejected`)}
                    style={styles.flexButton}
                  />
                </View>
              </View>
            ))
          ))}

        {tab === 'reports' &&
          (reports?.length === 0 ? (
            <AppText color="textSecondary">No open reports.</AppText>
          ) : (
            reports?.map((r) => (
              <View key={r.id} style={styles.card}>
                <Text style={styles.name}>
                  {r.reporter.first_name} reported {r.reported.first_name}
                </Text>
                <AppText variant="bodyStrong">{REASONS[r.reason] ?? r.reason}</AppText>
                {r.details && <AppText color="textSecondary">“{r.details}”</AppText>}
                <AppText variant="caption" color="textSecondary">
                  {r.reported.open_reports} open {r.reported.open_reports === 1 ? 'report' : 'reports'} on {r.reported.first_name}
                  {r.also_block ? ' · blocked by reporter' : ''}
                </AppText>
                <View style={styles.transcript}>
                  {r.recent_messages.map((m, i) => (
                    <Text key={i} style={styles.line}>
                      <Text style={styles.who}>{m.mine ? r.reporter.first_name : r.reported.first_name}: </Text>
                      {m.blocked ? '[blocked contact details]' : m.kind === 'voice' ? '[voice note]' : m.body}
                    </Text>
                  ))}
                </View>
                <View style={styles.buttons}>
                  <Button
                    label={`Ban ${r.reported.first_name}`}
                    variant="danger"
                    size={48}
                    disabled={busy === r.id}
                    onPress={() => act(r.id, () => api.adminResolveReport(r.id, 'ban'), `${r.reported.first_name} banned`)}
                    style={styles.flexButton}
                  />
                  <Button
                    label="Dismiss"
                    variant="tint"
                    size={48}
                    disabled={busy === r.id}
                    onPress={() => act(r.id, () => api.adminResolveReport(r.id, 'dismiss'), 'Report dismissed')}
                    style={styles.flexButton}
                  />
                </View>
              </View>
            ))
          ))}

        {tab === 'waitlist' &&
          cities?.map((c) => (
            <View key={c.city} style={styles.card}>
              <Text style={styles.name}>{c.city}</Text>
              <AppText color="textSecondary">
                {c.verified_girls} verified girls · {c.admitted_boys} boys in · {c.waiting_boys} waiting
              </AppText>
              <AppText variant="caption" color="textSecondary">
                Room for {c.room} more (3 boys per verified girl)
              </AppText>
              <Button
                label={`Admit next ${Math.min(c.room, c.waiting_boys)}`}
                size={48}
                disabled={busy === c.city || c.room === 0 || c.waiting_boys === 0}
                onPress={() => act(c.city, () => api.adminAdmitCity(c.city), 'Waitlist updated')}
              />
            </View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function AdminImage({ bucket, path, label }: { bucket: 'verification' | 'profile-media'; path: string; label: string }) {
  const url = useSignedUrl(bucket, path);
  return (
    <View style={styles.thumbWrap}>
      <View style={styles.thumb}>{url && <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />}</View>
      <AppText variant="small" color="textSecondary">
        {label}
      </AppText>
    </View>
  );
}

function AdminVideo({ bucket, path, label }: { bucket: 'verification' | 'profile-media'; path: string; label: string }) {
  const url = useSignedUrl(bucket, path);
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.voice}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      {open && url ? (
        <VideoPreviewStage uri={url} height={260} />
      ) : (
        <Button label={`Play ${label.toLowerCase()}`} variant="tint" size={44} disabled={!url} onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.screenX, paddingTop: space.sm },
  headerTitle: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: space.screenX, paddingTop: 12 },
  tab: { flex: 1, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.ink },
  tabTextOn: { color: colors.surface },
  content: { paddingHorizontal: space.screenX, paddingTop: 14, paddingBottom: space.xxl, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  mediaRow: { flexDirection: 'row', gap: 8 },
  thumbWrap: { gap: 4, alignItems: 'center' },
  thumb: { width: 72, height: 90, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.lockedTile },
  voice: { gap: 6 },
  buttons: { flexDirection: 'row', gap: 8 },
  flexButton: { flex: 1, alignSelf: 'auto' },
  transcript: { backgroundColor: colors.ground, borderRadius: 12, padding: 10, gap: 4 },
  line: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 18, color: colors.ink },
  who: { fontFamily: fontFamily.body700 },
});
