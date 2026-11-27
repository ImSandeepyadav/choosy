import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, BlurPhoto, Button, CardSkeleton, Icon, IconButton, InfoNote, RemoteVoice } from '@/components';
import { useMessageEvents } from '@/hooks/use-message-events';
import { api, type ChatList, type ChatListEntry } from '@/lib/api';
import { clockMs, timeAgo } from '@/lib/format';
import { errorMessage } from '@/lib/onboarding';
import { useFriendRequest } from '@/screens/discover/use-friend-request';
import { colors, fontFamily, space } from '@/theme';

// Design: "18 Chats" (girl), "30b Chats · boy", "S12 Empty chats · girl".

function preview(c: ChatListEntry): string {
  const last = c.last;
  if (!last) return 'Say hi';
  if (last.blocked) return 'Message blocked';
  if (last.kind === 'voice') return `Voice note · ${clockMs(last.duration_ms)}`;
  return last.body ?? '';
}

export function ChatsListScreen() {
  const router = useRouter();
  const [list, setList] = useState<ChatList | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await api.myChats());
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
  useMessageEvents(load);

  const request = useFriendRequest(load);
  const girl = list?.role === 'girl';
  const openChat = (id: string, params: Record<string, string> = {}) => router.push({ pathname: '/chat/[id]', params: { id, ...params } });

  const empty = list && list.chats.length === 0 && (list.answers?.length ?? 0) === 0 && (list.pending_sent?.length ?? 0) === 0;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            colors={[colors.primary]}
          />
        }>
        <AppText style={styles.title}>Chats</AppText>

        {list?.role === 'boy' && (
          <AppText variant="bodyStrong" color="textSecondary">
            New friendship slots: {list.slots_used ?? 0} / 3 filled
          </AppText>
        )}

        {!list && !loadError && <CardSkeleton />}
        {!list && loadError && (
          <View style={styles.loadError}>
            <AppText color="textSecondary">{loadError}</AppText>
            <Button label="Try again" variant="secondary" size={48} onPress={load} />
          </View>
        )}
        {list && loadError && (
          <AppText variant="caption" color="danger">
            {loadError}
          </AppText>
        )}

        {/* Girl: photo requests and level-ups waiting on her. */}
        {girl &&
          list.chats
            .filter((c) => c.photo_request_pending)
            .map((c) => (
              <View key={`pr-${c.friendship_id}`} style={styles.noticeTint}>
                <BlurPhoto blurPath={c.partner.blur_path} size={44} radius={22} />
                <Text style={styles.noticeText}>{c.partner.first_name} wants to see your photo</Text>
                <Button label="Reply" size={44} onPress={() => openChat(c.friendship_id, { reply: '1' })} />
              </View>
            ))}
        {list?.chats
          .filter((c) => c.level_up_unseen && c.status === 'active')
          .map((c) => (
            <View key={`lv-${c.friendship_id}`} style={styles.notice}>
              <View style={styles.ladderIcon}>
                <Icon name="ladder" size={22} color={colors.ink} />
              </View>
              <Text style={styles.noticeText}>
                Level {c.level} unlocked with {c.partner.first_name}
              </Text>
              <Button
                label="View"
                variant="tint"
                size={44}
                onPress={() => router.push({ pathname: '/level-up/[id]', params: { id: c.friendship_id } })}
              />
            </View>
          ))}

        {/* Girl: voice answers to her questions. */}
        {girl &&
          list.answers?.map((a) => (
            <View key={a.question_id} style={styles.answer}>
              <View style={styles.answerHead}>
                <BlurPhoto blurPath={a.boy.blur_path} size={40} radius={20} />
                <View style={styles.flex}>
                  <Text style={styles.answerTitle}>{a.boy.first_name} answered your question</Text>
                  <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                    {a.text}
                  </AppText>
                </View>
                <IconButton
                  icon="close"
                  tone="grey"
                  accessibilityLabel="Dismiss"
                  onPress={() => api.dismissAnswer(a.question_id).then(load).catch(() => {})}
                />
              </View>
              <RemoteVoice bucket="voice-replies" path={a.answer_path} seconds={Math.round(a.duration_ms / 1000)} seed={11} />
              <Button
                label={request.busyId === a.boy.id ? 'Sending…' : 'Friend request'}
                size={48}
                disabled={request.busyId === a.boy.id}
                onPress={() => request.send(a.boy.id, a.boy.first_name ?? 'He')}
                style={styles.stretch}
              />
            </View>
          ))}

        {list && list.chats.length > 0 && (
          <View style={styles.listCard}>
            {list.chats.map((c, i) => (
              <Pressable
                key={c.friendship_id}
                accessibilityRole="button"
                onPress={() => openChat(c.friendship_id)}
                style={[styles.row, i < list.chats.length - 1 && styles.divider]}>
                <BlurPhoto blurPath={c.partner.blur_path} size={52} radius={26} tone={i} long={!girl} locked={c.level < 3} />
                <View style={styles.rowText}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>{c.partner.first_name}</Text>
                    <View style={[styles.level, c.level === 5 && styles.levelBest]}>
                      {c.level === 5 && <Icon name="star" size={12} color={colors.ink} strokeWidth={2.2} />}
                      <Text style={[styles.levelText, c.level === 5 && styles.levelBestText]}>
                        {c.level === 5 ? 'Best Friend' : `Level ${c.level}`}
                      </Text>
                    </View>
                    {c.status === 'frozen' && <Text style={styles.frozen}>In review</Text>}
                  </View>
                  <Text style={styles.preview} numberOfLines={1}>
                    {preview(c)}
                  </Text>
                </View>
                <View style={styles.meta}>
                  {c.last && <Text style={styles.time}>{timeAgo(c.last.at)}</Text>}
                  {c.unread > 0 && (
                    <View style={styles.unread} accessibilityLabel={`${c.unread} unread`}>
                      <Text style={styles.unreadText}>{c.unread > 99 ? '99+' : c.unread}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {girl &&
          list.pending_sent?.map((p) => (
            <View key={`${p.first_name}-${p.created_at}`} style={styles.pending}>
              <Icon name="clock" size={18} color={colors.textSecondary} />
              <AppText color="textSecondary" style={styles.pendingText}>
                Request sent to {p.first_name}.
              </AppText>
            </View>
          ))}

        {list?.role === 'boy' &&
          list.answered_waiting?.map((name, i) => (
            <View key={`${name}-${i}`} style={styles.pending}>
              <Icon name="clock" size={18} color={colors.textSecondary} />
              <AppText color="textSecondary" style={styles.pendingText}>
                {`You answered ${name}'s question. She decides next.`}
              </AppText>
            </View>
          ))}

        {list?.role === 'boy' && (
          <InfoNote icon="shield">{"You can't start a chat on Choosy. New chats appear here when you accept a girl's request."}</InfoNote>
        )}

        {girl && empty && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon name="chat" size={40} color={colors.primary} />
            </View>
            <AppText style={styles.emptyTitle}>No chats yet</AppText>
            <AppText color="textSecondary" style={styles.center}>
              When a boy accepts your request, the chat opens here.
            </AppText>
            <Button label="Go to Discover" size={48} onPress={() => router.navigate('/(girl)/(tabs)/dhundo')} style={styles.centerButton} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  content: { paddingHorizontal: space.screenX, paddingTop: space.sm, paddingBottom: space.xxl, gap: 12 },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36, marginBottom: 4 },
  noticeTint: { backgroundColor: colors.purpleTint, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  notice: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  noticeText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 14, lineHeight: 20, color: colors.ink },
  ladderIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  answer: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 14, gap: 12 },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  answerTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  flex: { flex: 1, gap: 2 },
  stretch: { alignSelf: 'stretch' },
  loadError: { alignItems: 'flex-start', gap: 12, paddingVertical: 8 },
  listCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, overflow: 'hidden', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  level: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: colors.purpleTint, flexDirection: 'row', alignItems: 'center', gap: 4 },
  levelBest: { backgroundColor: colors.accent },
  levelText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.primary },
  levelBestText: { color: colors.ink },
  frozen: { fontFamily: fontFamily.body600, fontSize: 12, color: colors.danger },
  preview: { fontFamily: fontFamily.body400, fontSize: 14, color: colors.textSecondary },
  meta: { alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.ink },
  time: { alignSelf: 'flex-end', fontFamily: fontFamily.body400, fontSize: 12, color: colors.textSecondary },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  pendingText: { flex: 1, fontSize: 14 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 64, paddingHorizontal: 12 },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fontFamily.display700, fontSize: 26, lineHeight: 31, textAlign: 'center' },
  center: { textAlign: 'center' },
  centerButton: { alignSelf: 'center', marginTop: 8 },
});
