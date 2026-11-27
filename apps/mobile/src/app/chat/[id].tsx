import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, BlurPhoto, Button, CoinDot, Icon, IconButton, RemoteVoice, Skeleton } from '@/components';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { api, type ChatState, type Message, type PartnerMedia } from '@/lib/api';
import { clockMs, dayLabel } from '@/lib/format';
import { CONTENT_TYPES, newObjectId, uploadFile } from '@/lib/media';
import { errorCode, errorMessage } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { LadderSheet, MoreSheet, PhotoReplySheet, PhotoRequestSentSheet, UnlockSheet } from '@/screens/chats/ChatSheets';
import { colors, fontFamily } from '@/theme';

// Design: "19 Chat · Level 1", "20 Question of the day · revealed", "25b Chat · Level 3",
// "31 Boy chat · Level 1", "S5 Photo request cooldown", "S6 Question of the day · waiting".

const ICEBREAKERS = [
  'What does your perfect weekend look like?',
  "What's a place in Delhi you'd show a friend?",
  "What's the best thing you ate this week?",
];
const VOICE_MAX = 60;

export default function ChatScreen() {
  const { id, reply } = useLocalSearchParams<{ id: string; reply?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { session } = useAuth();
  const uid = session?.user.id;

  const [state, setState] = useState<ChatState | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [qotd, setQotd] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'ladder' | 'unlock' | 'reply' | 'sent' | 'more' | null>(reply ? 'reply' : null);
  const [media, setMedia] = useState<PartnerMedia | null>(null);
  const [ownVideo, setOwnVideo] = useState(false);
  const [blockedNote, setBlockedNote] = useState(false);
  // Days left on a "not now" photo request (S5), worked out when the state loads.
  const [cooldownDays, setCooldownDays] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const shownLevelUp = useRef(false);
  const rec = useVoiceRecorder(VOICE_MAX, 1);

  const loadState = useCallback(async () => {
    try {
      const s = await api.chatState(id);
      setState(s);
      setLoadError(null);
      const until = s.photo_request?.cooldown_until;
      setCooldownDays(until ? Math.ceil((new Date(until).getTime() - Date.now()) / 86400000) : 0);
      if (!shownLevelUp.current && s.level > s.level_seen && s.level >= 2) {
        shownLevelUp.current = true;
        router.push({ pathname: '/level-up/[id]', params: { id } });
      }
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, [id, router]);

  const loadMessages = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('messages').select('*').eq('friendship_id', id).order('created_at').limit(300);
    if (data) setMessages(data);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      loadState();
      loadMessages();
      api.markChatRead(id).catch(() => {});
      // Leaving the chat also counts as having read it.
      return () => {
        api.markChatRead(id).catch(() => {});
      };
    }, [id, loadState, loadMessages]),
  );

  // Live updates: new messages and level / status changes.
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client
      .channel(`chat-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `friendship_id=eq.${id}` }, (payload) => {
        const m = payload.new as Message;
        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
        if (m.kind === 'system' || m.sender_id !== uid) {
          loadState();
          api.markChatRead(id).catch(() => {});
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friendships', filter: `id=eq.${id}` }, () => loadState())
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [id, uid, loadState]);

  // Does the girl have a profile video (for "Photo + video")?
  useEffect(() => {
    if (!supabase || !uid || state?.role !== 'girl') return;
    supabase
      .from('profile_media')
      .select('id')
      .eq('user_id', uid)
      .eq('kind', 'video')
      .limit(1)
      .then(({ data }) => setOwnVideo((data?.length ?? 0) > 0));
  }, [uid, state?.role]);

  const append = (m: Message) => setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));

  const sendText = async (body: string) => {
    const t = body.trim();
    if (!t) return;
    setBusy('send');
    try {
      const m = await api.sendText(id, t);
      append(m);
      setText('');
      setBlockedNote(m.blocked);
      loadState();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const sendVoice = async () => {
    if (!rec.take || !uid) return;
    setBusy('voice');
    try {
      const path = `${uid}/${id}/${newObjectId()}.m4a`;
      await uploadFile('chat-voice', path, rec.take.uri, CONTENT_TYPES.m4a);
      append(await api.sendVoice(id, path, rec.take.durationMs));
      rec.reset();
      loadState();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const run = async (key: string, action: () => Promise<ChatState | void>, after?: () => void) => {
    setBusy(key);
    try {
      const s = await action();
      if (s) setState(s);
      after?.();
      loadMessages();
    } catch (e) {
      if (errorCode(e) === 'NOT_ENOUGH_COINS') {
        setSheet(null);
        router.push({ pathname: '/coins', params: { need: '25' } });
      } else toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openUnlock = async () => {
    setSheet('unlock');
    if (!media) setMedia(await api.partnerMedia(id).catch(() => null));
  };

  if (!state) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <IconButton icon="back" accessibilityLabel="Back" tone="white" onPress={() => router.back()} />
        </View>
        {loadError ? (
          <View style={styles.loadError}>
            <AppText color="textSecondary" style={styles.center}>
              {loadError}
            </AppText>
            <Button label="Try again" size={48} variant="secondary" onPress={loadState} />
          </View>
        ) : (
          <View style={styles.loading} accessibilityLabel="Loading chat">
            <Skeleton width="55%" height={44} radius={18} />
            <View style={styles.loadingRight}>
              <Skeleton width="40%" height={44} radius={18} />
            </View>
            <Skeleton width="65%" height={44} radius={18} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const girl = state.role === 'girl';
  const name = state.partner.first_name ?? 'They';
  const active = state.status === 'active';
  const pr = state.photo_request;
  const allowPaid = 'allow_paid_unlock' in state.partner ? state.partner.allow_paid_unlock : false;
  const icebreaker = ICEBREAKERS[(messages.length + (id.charCodeAt(0) || 0)) % ICEBREAKERS.length];

  let progress = '';
  if (state.level === 1) progress = state.days_to_voice > 0 ? `${state.days_to_voice} more ${state.days_to_voice === 1 ? 'day' : 'days'}, then voice notes` : 'Voice notes open soon';
  else if (state.level === 2)
    progress = state.me_revealed ? `Waiting for ${name} to tap Reveal` : 'Both tap Reveal to become Friends';
  else if (state.level === 3) progress = `${state.days_to_close} more active days to Close friend`;
  else if (state.level === 4)
    progress = state.days_to_best > 0 ? `${state.days_to_best} more active days to Best Friend` : state.me_bf_confirm ? `Waiting for ${name} to confirm` : 'Ready for Best Friend';
  else progress = 'Best Friend · a private badge only you two see';

  // Messages with day separators.
  const rows: ({ type: 'day'; label: string } | { type: 'msg'; m: Message })[] = [];
  let lastDay = '';
  for (const m of messages) {
    const d = dayLabel(m.created_at);
    if (d !== lastDay) {
      rows.push({ type: 'day', label: d });
      lastDay = d;
    }
    rows.push({ type: 'msg', m });
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.headerWrap}>
        <View style={styles.header}>
          <IconButton icon="back" accessibilityLabel="Back" tone="white" onPress={() => router.back()} />
          <BlurPhoto blurPath={state.partner.blur_path} size={40} radius={20} long={!girl} locked={state.level < 3} />
          <View style={styles.flex}>
            <Text style={styles.name}>{name}</Text>
            <AppText variant="caption" color="textSecondary">
              Level {state.level}: {state.level_name}
            </AppText>
          </View>
          <IconButton icon="more" accessibilityLabel="More options" tone="white" onPress={() => setSheet('more')} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="View friendship ladder" onPress={() => setSheet('ladder')} style={styles.levelRow}>
          <View style={styles.levelBar}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View key={n} style={[styles.levelSeg, n <= state.level && styles.levelSegOn]} />
            ))}
          </View>
          <Text style={styles.levelText} numberOfLines={1}>
            {progress}
          </Text>
          <Icon name="right" size={16} color={colors.textSecondary} />
        </Pressable>

        {/* Level 2 → 3: Reveal. Level 4 → 5: confirm. */}
        {active && state.level === 2 && !state.me_revealed && (
          <Bar icon="eye" text={`Ready to see each other's photos, ${name}?`}>
            <Button label="Reveal" size={44} disabled={busy === 'reveal'} onPress={() => run('reveal', () => api.revealPhotos(id))} />
          </Bar>
        )}
        {active && state.level === 4 && state.days_to_best === 0 && !state.me_bf_confirm && (
          <Bar icon="star" text={`Make ${name} your Best Friend?`}>
            <Button label="Confirm" size={44} disabled={busy === 'bf'} onPress={() => run('bf', () => api.confirmBestFriend(id))} />
          </Bar>
        )}

        {/* Photos and video. */}
        {state.level >= 3 ? (
          <Bar icon="image" text={girl ? `Photos and ${name}'s video are unlocked` : `${name}'s photos are unlocked`}>
            <View style={styles.barButtons}>
              <Button label="View" variant="tint" size={44} onPress={() => router.push({ pathname: '/media/[id]', params: { id } })} />
              {girl && active && (
                <Button label="Give tags" size={44} onPress={() => router.push({ pathname: '/tags/[id]', params: { id } })} />
              )}
            </View>
          </Bar>
        ) : state.media_open ? (
          <Bar icon="image" text={`${name}'s ${girl ? 'photos and video are' : 'photo is'} open`}>
            <Button label="View" variant="tint" size={44} onPress={() => router.push({ pathname: '/media/[id]', params: { id } })} />
          </Bar>
        ) : girl ? (
          allowPaid && active ? (
            <Pressable accessibilityRole="button" onPress={openUnlock} style={styles.unlockBar}>
              <Icon name="image" size={18} color={colors.primary} />
              <Text style={styles.unlockText}>{`See ${name}'s photos and video`}</Text>
              <View style={styles.coinTag}>
                <CoinDot size={14} />
                <Text style={styles.coinTagText}>25 coins</Text>
              </View>
            </Pressable>
          ) : null
        ) : null}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView ref={scroll} contentContainerStyle={styles.messages} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          {/* Girl: photo request waiting on her. */}
          {girl && pr?.status === 'pending' && active && (
            <View style={styles.noticeTint}>
              <Text style={styles.noticeText}>{name} wants to see your photo</Text>
              <Button label="Reply" size={44} onPress={() => setSheet('reply')} />
            </View>
          )}

          {/* Boy: ask for her photo (31), waiting, yes, or cooldown (S5). */}
          {!girl && state.level < 3 && !state.media_open && active && (
            <>
              {(!pr || (pr.status === 'declined' && cooldownDays <= 0)) && (
                <View style={styles.photoAsk}>
                  <BlurPhoto blurPath={state.partner.blur_path} size={44} radius={22} long />
                  <Text style={styles.noticeText}>{`Want to see ${name}'s photo? It opens only if she says yes.`}</Text>
                  <Button
                    label="Send request"
                    variant="tint"
                    size={44}
                    disabled={busy === 'pr'}
                    onPress={() => run('pr', () => api.requestPhoto(id), () => setSheet('sent'))}
                  />
                </View>
              )}
              {pr?.status === 'pending' && (
                <View style={styles.photoAsk}>
                  <Icon name="clock" size={20} color={colors.primary} />
                  <Text style={styles.noticeText}>{`Waiting for ${name}'s answer to your photo request`}</Text>
                </View>
              )}
              {(pr?.status === 'photo' || pr?.status === 'photo_video') && (
                <View style={styles.photoAsk}>
                  <Icon name="check" size={20} color={colors.positive} />
                  <Text style={styles.noticeText}>{`${name} said yes. See it now for 25 coins, or free at Level 3.`}</Text>
                  <Button label="See it" size={44} onPress={openUnlock} />
                </View>
              )}
              {pr?.status === 'declined' && cooldownDays > 0 && (
                <View style={styles.cooldown}>
                  <View style={styles.cooldownHead}>
                    <Icon name="clock" size={20} color={colors.primary} />
                    <View style={styles.flex}>
                      <Text style={styles.cooldownTitle}>{name} said not now</Text>
                      <AppText variant="caption" color="textSecondary">
                        You can ask again in {cooldownDays} {cooldownDays === 1 ? 'day' : 'days'}. Photos can also open at Level 3.
                      </AppText>
                    </View>
                  </View>
                  <Button
                    label={`Send request · in ${cooldownDays} ${cooldownDays === 1 ? 'day' : 'days'}`}
                    variant="secondary"
                    size={44}
                    disabled
                    style={styles.stretchButton}
                  />
                  <View style={styles.quickReplies}>
                    {["No worries, let's chat first.", 'Sure, no rush.'].map((q) => (
                      <Pressable key={q} accessibilityRole="button" onPress={() => sendText(q)} style={styles.quick}>
                        <Text style={styles.quickText}>{q}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}

          {girl && state.level === 1 && active && (
            <View style={styles.icebreaker}>
              <View style={styles.flex}>
                <Text style={styles.icebreakerLabel}>Icebreaker</Text>
                <Text style={styles.icebreakerText}>{icebreaker}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => sendText(icebreaker)} style={styles.icebreakerSend} hitSlop={6}>
                <Text style={styles.icebreakerSendText}>Send</Text>
              </Pressable>
            </View>
          )}

          {rows.map((r, i) =>
            r.type === 'day' ? (
              <Text key={`day-${i}`} style={styles.day}>
                {r.label}
              </Text>
            ) : (
              <MessageBubble key={r.m.id} m={r.m} mine={r.m.sender_id === uid} name={name} />
            ),
          )}

          {blockedNote && (
            <View style={styles.blockedInfo} accessibilityRole="alert">
              <Icon name="shield" size={18} color={colors.primary} />
              <AppText variant="caption" style={styles.flex}>
                Your message had contact details. Numbers, Insta IDs and links stay blocked until Level 4.
              </AppText>
            </View>
          )}

          {active && <QotdCard state={state} name={name} value={qotd} onChange={setQotd} busy={busy === 'qotd'} onSend={() => run('qotd', () => api.answerQotd(id, qotd.trim()), () => setQotd(''))} />}

          {state.status === 'frozen' && (
            <View style={styles.frozen}>
              <Icon name="shield" size={18} color={colors.danger} />
              <AppText variant="bodyStrong" color="danger" style={styles.flex}>
                This chat is frozen while the Choosy team reviews a report.
              </AppText>
            </View>
          )}
          {state.status === 'ended' && (
            <AppText color="textSecondary" style={styles.center}>
              This chat has ended.
            </AppText>
          )}
        </ScrollView>

        {active && (
          <View style={styles.composer}>
            {rec.recording || rec.take ? (
              <View style={styles.recRow}>
                <IconButton
                  icon="close"
                  tone="grey"
                  accessibilityLabel="Cancel voice note"
                  onPress={async () => {
                    if (rec.recording) await rec.stop();
                    rec.reset();
                  }}
                />
                <View style={styles.recInfo}>
                  {rec.recording ? (
                    <Text style={styles.recText}>Recording… {clockMs(rec.elapsed * 1000)}</Text>
                  ) : (
                    rec.take && <Text style={styles.recText}>Voice note · {clockMs(rec.take.durationMs)}</Text>
                  )}
                </View>
                {rec.recording ? (
                  <IconButton icon="stop" accessibilityLabel="Stop recording" color={colors.danger} onPress={rec.stop} />
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Send voice note" disabled={busy === 'voice'} onPress={sendVoice} style={styles.send}>
                    <Icon name="send" size={20} color={colors.surface} />
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={styles.inputRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={state.can_voice ? 'Record a voice note' : 'Voice notes unlock at Level 2'}
                  onPress={() => (state.can_voice ? rec.start() : toast('Voice notes open at Level 2.'))}
                  style={styles.mic}>
                  <Icon name="mic" size={20} color={colors.textSecondary} />
                  {!state.can_voice && (
                    <View style={styles.micLock}>
                      <Icon name="lock" size={10} color={colors.surface} strokeWidth={2.4} />
                    </View>
                  )}
                </Pressable>
                <TextInput
                  accessibilityLabel="Message"
                  value={text}
                  onChangeText={setText}
                  placeholder="Write a message"
                  placeholderTextColor="#A39BB3"
                  style={styles.input}
                  multiline
                  maxLength={1000}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send"
                  disabled={!text.trim() || busy === 'send'}
                  onPress={() => sendText(text)}
                  style={[styles.send, !text.trim() && styles.sendOff]}>
                  <Icon name="send" size={20} color={colors.surface} />
                </Pressable>
              </View>
            )}
            {rec.error && (
              <AppText variant="caption" color="danger">
                {rec.error}
              </AppText>
            )}
          </View>
        )}
      </KeyboardAvoidingView>

      <LadderSheet visible={sheet === 'ladder'} level={state.level} onClose={() => setSheet(null)} />
      <UnlockSheet
        visible={sheet === 'unlock'}
        name={name}
        what={girl ? 'photos and video' : pr?.status === 'photo_video' ? 'photo and video' : 'photo'}
        blurPaths={media?.photos.map((p) => p.blur_path) ?? [state.partner.blur_path]}
        hasVideo={girl ? !!media?.video : pr?.status === 'photo_video'}
        coins={state.coins}
        busy={busy === 'unlock'}
        onUnlock={() =>
          run(
            'unlock',
            async () => {
              const s = await api.unlockMedia(id);
              toast(`25 coins spent · ${s.coins} left`);
              return s;
            },
            () => {
              setSheet(null);
              router.push({ pathname: '/media/[id]', params: { id } });
            },
          )
        }
        onBuyCoins={() => {
          setSheet(null);
          router.push({ pathname: '/coins', params: { need: String(Math.max(0, 25 - state.coins)) } });
        }}
        onClose={() => setSheet(null)}
      />
      <PhotoReplySheet
        visible={sheet === 'reply' && girl && pr?.status === 'pending'}
        name={name}
        blurPath={state.partner.blur_path}
        hasVideo={ownVideo}
        busy={busy === 'reply'}
        onAnswer={(answer) => pr && run('reply', () => api.respondPhotoRequest(pr.id, answer), () => setSheet(null))}
        onClose={() => setSheet(null)}
      />
      <PhotoRequestSentSheet visible={sheet === 'sent'} name={name} onClose={() => setSheet(null)} />
      <MoreSheet
        visible={sheet === 'more'}
        name={name}
        onClose={() => setSheet(null)}
        onLadder={() => setSheet('ladder')}
        onReport={() => {
          setSheet(null);
          router.push({ pathname: '/report/[id]', params: { id, name } });
        }}
        onBlock={() =>
          run('block', () => api.blockUser(state.partner.id), () => {
            setSheet(null);
            toast(`${name} is blocked`);
            router.back();
          })
        }
      />
    </SafeAreaView>
  );
}

function Bar({ icon, text, children }: { icon: 'eye' | 'star' | 'image'; text: string; children: React.ReactNode }) {
  return (
    <View style={styles.bar}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={styles.barText}>{text}</Text>
      {children}
    </View>
  );
}

function MessageBubble({ m, mine, name }: { m: Message; mine: boolean; name: string }) {
  if (m.kind === 'system') {
    return <Text style={styles.system}>{m.body}</Text>;
  }
  if (m.blocked) {
    return (
      <View style={[styles.blocked, mine ? styles.right : styles.left]}>
        <View style={styles.blockedRow}>
          <Icon name="eyeoff" size={16} color={colors.textSecondary} />
          <Text style={styles.blockedText}>Message blocked</Text>
        </View>
        {!mine && (
          <Text style={styles.blockedNote}>{`${name}'s message had contact details. Numbers, Insta IDs and links stay blocked until Level 4.`}</Text>
        )}
      </View>
    );
  }
  if (m.kind === 'voice') {
    return (
      <View style={[styles.bubble, styles.voiceBubble, mine ? styles.mine : styles.theirs]}>
        <RemoteVoice bucket="chat-voice" path={m.voice_path} seconds={Math.round((m.duration_ms ?? 0) / 1000)} dark={mine} seed={(m.id.charCodeAt(0) % 7) + 1} />
      </View>
    );
  }
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      <Text style={[styles.bubbleText, mine && styles.mineText]}>{m.body}</Text>
    </View>
  );
}

type QotdProps = { state: ChatState; name: string; value: string; onChange: (v: string) => void; busy: boolean; onSend: () => void };

/** Question of the day in its three states (component sheet). */
function QotdCard({ state, name, value, onChange, busy, onSend }: QotdProps) {
  const q = state.qotd;
  const both = !!q.mine && !!q.theirs;
  return (
    <View style={styles.qotd}>
      <View style={styles.qotdHead}>
        <View style={styles.qotdTag}>
          <Text style={styles.qotdTagText}>Question of the day</Text>
        </View>
        {both ? (
          <View style={styles.qotdBoth}>
            <Icon name="check" size={14} color={colors.positive} />
            <AppText variant="small" color="positive">
              You both answered
            </AppText>
          </View>
        ) : (
          !q.mine && (
            <AppText variant="small" color="textSecondary" style={styles.qotdHint}>
              Revealed after you both answer
            </AppText>
          )
        )}
      </View>
      <Text style={styles.qotdQuestion}>{q.question}</Text>
      {!q.mine ? (
        <View style={styles.qotdRow}>
          <TextInput
            accessibilityLabel="Your answer"
            value={value}
            onChangeText={onChange}
            placeholder="Write your answer"
            placeholderTextColor="#A39BB3"
            maxLength={200}
            style={styles.qotdInput}
          />
          <Button label="Reply" size={44} disabled={!value.trim() || busy} onPress={onSend} />
        </View>
      ) : (
        <View style={styles.qotdAnswers}>
          <Text style={styles.qotdAnswer}>
            <Text style={styles.qotdWho}>You </Text>
            {q.mine}
          </Text>
          {both ? (
            <Text style={styles.qotdAnswer}>
              <Text style={styles.qotdWho}>{name} </Text>
              {q.theirs}
            </Text>
          ) : (
            <View style={styles.qotdWait}>
              <Icon name="clock" size={16} color={colors.textSecondary} />
              <AppText variant="caption" color="textSecondary">
                {`You answered. Waiting for ${name}'s answer`}
              </AppText>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  loading: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  loadingRight: { alignItems: 'flex-end' },
  loadError: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, paddingHorizontal: 32 },
  stretchButton: { alignSelf: 'stretch' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  headerWrap: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 10 },
  name: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 10 },
  levelBar: { width: 110, flexDirection: 'row', gap: 4 },
  levelSeg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line },
  levelSegOn: { backgroundColor: colors.primary },
  levelText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 13, color: colors.textSecondary },
  bar: {
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.purpleTint,
    paddingHorizontal: 20,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  barText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 14, color: colors.ink },
  barButtons: { flexDirection: 'row', gap: 6 },
  unlockBar: {
    minHeight: 44,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.purpleTint,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  unlockText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 14, color: colors.ink },
  coinTag: {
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
  coinTagText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.ink },
  messages: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, gap: 10 },
  noticeTint: { backgroundColor: colors.purpleTint, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeText: { flex: 1, fontFamily: fontFamily.body600, fontSize: 14, lineHeight: 20, color: colors.ink },
  photoAsk: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cooldown: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, gap: 10 },
  cooldownHead: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  cooldownTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  quickReplies: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.primary, paddingHorizontal: 14, justifyContent: 'center' },
  quickText: { fontFamily: fontFamily.body600, fontSize: 14, color: colors.primary },
  icebreaker: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#B9AFC9',
    borderRadius: 16,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icebreakerLabel: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.textSecondary },
  icebreakerText: { fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 19, color: colors.ink },
  icebreakerSend: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  icebreakerSendText: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.primary },
  day: { alignSelf: 'center', fontFamily: fontFamily.body600, fontSize: 12, color: colors.textSecondary, paddingVertical: 2 },
  system: { alignSelf: 'center', textAlign: 'center', fontFamily: fontFamily.body600, fontSize: 12, color: colors.textSecondary, paddingHorizontal: 24 },
  bubble: { maxWidth: '78%', paddingVertical: 10, paddingHorizontal: 14 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderRadius: 18, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 18, borderBottomLeftRadius: 4 },
  bubbleText: { fontFamily: fontFamily.body400, fontSize: 15, lineHeight: 21, color: colors.ink },
  mineText: { color: colors.surface },
  voiceBubble: { width: '78%' },
  blocked: { maxWidth: '78%', gap: 6 },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.ground,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#B9AFC9',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  blockedText: { fontFamily: fontFamily.body400, fontSize: 14, color: colors.textSecondary },
  blockedNote: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 18, color: colors.ink, backgroundColor: colors.purpleTint, borderRadius: 14, padding: 10 },
  blockedInfo: { flexDirection: 'row', gap: 10, backgroundColor: colors.purpleTint, borderRadius: 16, padding: 12 },
  frozen: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#FBE9E7', borderRadius: 16, padding: 12 },
  qotd: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 14, gap: 10 },
  qotdHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  qotdTag: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.accent, justifyContent: 'center' },
  qotdTagText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.ink },
  qotdHint: { flexShrink: 1, textAlign: 'right', fontFamily: fontFamily.body400 },
  qotdBoth: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qotdQuestion: { fontFamily: fontFamily.display700, fontSize: 19, lineHeight: 24, color: colors.ink },
  qotdRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  qotdInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.ground,
    paddingHorizontal: 14,
    fontFamily: fontFamily.body400,
    fontSize: 15,
    color: colors.ink,
  },
  qotdAnswers: { gap: 6 },
  qotdAnswer: { fontFamily: fontFamily.body400, fontSize: 15, lineHeight: 21, color: colors.ink },
  qotdWho: { fontFamily: fontFamily.body700 },
  qotdWait: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  composer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, gap: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  mic: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center' },
  micLock: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.ground,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: fontFamily.body400,
    fontSize: 15,
    color: colors.ink,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.5 },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recInfo: { flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.purpleTint, justifyContent: 'center', paddingHorizontal: 16 },
  recText: { fontFamily: fontFamily.body600, fontSize: 15, color: colors.primary },
});
