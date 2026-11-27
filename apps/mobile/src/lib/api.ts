import type { Database, Tables } from './database.types';
import type { Bucket } from './media';
import { supabase } from './supabase';

// Typed wrappers for the Module 3–7 RPCs. Most return jsonb shaped by the migration;
// the types below mirror those shapes (supabase/migrations/*_social.sql, *_coins.sql, *_admin.sql).

type Functions = Database['public']['Functions'];

export type VoiceRef = { path: string; question: string; duration_ms: number };

export type BoyCard = {
  id: string;
  first_name: string | null;
  age: number | null;
  area: string | null;
  city: string | null;
  good_for: string[];
  languages: string[];
  allow_paid_unlock: boolean;
  trusted: boolean;
  super_friend: boolean;
  is_new: boolean;
  selfie_verified: boolean;
  boosted: boolean;
  girl_tags: string[];
  voice: VoiceRef | null;
  /** Plus: up to 3 approved intros on different questions; otherwise the latest. */
  voices: VoiceRef[];
  blur_path: string | null;
  photo_count: number;
};

export type GirlCard = {
  id: string;
  first_name: string | null;
  age: number | null;
  area: string | null;
  city: string | null;
  looking_for: string[];
  blur_path: string | null;
};

export type Limits = {
  premium: boolean;
  requests_per_day: number;
  questions_per_day: number;
  requests_today: number;
  questions_today: number;
};

export type DiscoverStatus = Limits & { verified: boolean; coins: number };

export type BoyProfile = BoyCard & { pending_question: boolean; request_status: string | null };

export type InboxItem =
  | { type: 'question'; id: string; text: string; created_at: string; girl: GirlCard }
  | { type: 'request'; id: string; created_at: string; girl: GirlCard };

export type Inbox = {
  slots_used: number;
  boost_until: string | null;
  views_today: number;
  coins: number;
  slot_friendships: { friendship_id: string; level: number; active_days: number; girl: GirlCard }[];
  items: InboxItem[];
};

export type LastMessage = {
  kind: 'text' | 'voice' | 'system';
  body: string | null;
  blocked: boolean;
  duration_ms: number | null;
  mine: boolean;
  at: string;
};

export type ChatListEntry = {
  friendship_id: string;
  level: number;
  status: 'active' | 'frozen' | 'ended';
  level_up_unseen: boolean;
  partner: BoyCard | GirlCard;
  last: LastMessage | null;
  unread: number;
  photo_request_pending: boolean;
};

export type AnswerEntry = {
  question_id: string;
  text: string;
  answer_path: string;
  duration_ms: number;
  answered_at: string;
  boy: BoyCard;
};

export type ChatList = {
  role: 'girl' | 'boy';
  slots_used: number | null;
  chats: ChatListEntry[];
  answers: AnswerEntry[] | null;
  pending_sent: { first_name: string; created_at: string }[] | null;
  answered_waiting: string[] | null;
};

export type PhotoRequestState = {
  id: string;
  status: 'pending' | 'photo' | 'photo_video' | 'declined';
  created_at: string;
  responded_at: string | null;
  cooldown_until: string | null;
};

export type ChatState = {
  friendship_id: string;
  role: 'girl' | 'boy';
  status: 'active' | 'frozen' | 'ended';
  level: number;
  level_name: string;
  level_seen: number;
  active_days: number;
  days_to_voice: number;
  days_to_close: number;
  days_to_best: number;
  can_voice: boolean;
  can_share_contact: boolean;
  me_revealed: boolean;
  partner_revealed: boolean;
  me_bf_confirm: boolean;
  partner_bf_confirm: boolean;
  partner: BoyCard | GirlCard;
  media_open: boolean;
  partner_viewed_my_media: boolean;
  coins: number;
  tags_given: string[] | null;
  photo_request: PhotoRequestState | null;
  qotd: { question: string; mine: string | null; theirs: string | null; partner_answered: boolean };
};

export type Message = Tables<'messages'>;

export type PartnerMedia = {
  photos: { path: string; blur_path: string | null }[];
  video: { path: string; duration_ms: number | null } | null;
};

export type Wallet = {
  balance: number;
  premium_until: string | null;
  plus_until: string | null;
  boost_until: string | null;
  test_payments: boolean;
  history: { delta: number; reason: string; created_at: string }[];
};

export type ProfileStats = {
  trusted: boolean;
  girl_tags: string[];
  views_7d: number;
  plays_7d: number;
  requests_7d: number;
};

export type AdminQueueItem = {
  user_id: string;
  role: 'girl' | 'boy';
  first_name: string | null;
  age: number | null;
  area: string | null;
  city: string | null;
  verification_status: string;
  waitlist_status: string;
  selfie_path: string;
  video_selfie_path: string | null;
  voice: { path: string; question: string; status: string } | null;
  video: { path: string; status: string } | null;
  photos: string[];
  /** Set when this sign-in email belonged to an account deleted while banned or reported. */
  returning: 'banned' | 'reported' | null;
  submitted_at: string;
};

export type AdminReport = {
  id: string;
  reason: string;
  details: string | null;
  also_block: boolean;
  created_at: string;
  reporter: { id: string; first_name: string | null; role: string };
  reported: { id: string; first_name: string | null; role: string; open_reports: number };
  recent_messages: { mine: boolean; body: string | null; kind: string; blocked: boolean; at: string }[];
};

export type ReviewItem = { status: 'pending' | 'approved' | 'rejected'; reason: string | null } | null;
export type ReviewDetails = { selfie: ReviewItem; voice: ReviewItem; video: ReviewItem };

export type Invite = { code: string; invited_by: string | null; can_redeem: boolean; friends_verified: number };

export type AdminCity = { city: string; verified_girls: number; admitted_boys: number; waiting_boys: number; room: number };

/** Calls an RPC and throws its error, so callers can map the message with errorMessage(). */
export async function rpc<T, F extends keyof Functions = keyof Functions>(fn: F, args?: Functions[F]['Args']): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured');
  // The generated Args types are too strict for a generic wrapper; each export below pins them.
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: object) => Promise<{ data: unknown; error: Error | null }>)(
    fn as string,
    args as object | undefined,
  );
  if (error) throw error;
  return data as T;
}

export const api = {
  discoverStatus: () => rpc<DiscoverStatus>('discover_status'),
  discoverFeed: (filters: { purpose?: string | null; city?: string | null; trustedOnly?: boolean; languages?: string[] }) =>
    rpc<BoyCard[]>('discover_feed', {
      p_purpose: filters.purpose ?? undefined,
      p_city: filters.city ?? undefined,
      p_trusted_only: filters.trustedOnly ?? false,
      p_languages: filters.languages?.length ? filters.languages : undefined,
    }),
  viewBoy: (boyId: string) => rpc<BoyProfile>('view_boy', { p_boy: boyId }),
  recordVoicePlay: (boyId: string) => rpc<void>('record_voice_play', { p_boy: boyId }),
  sendQuestion: (boyId: string, text: string) => rpc<Limits & { id: string }>('send_question', { p_boy: boyId, p_text: text }),
  sendFriendRequest: (boyId: string, useCoins = false) =>
    rpc<Limits & { id: string }>('send_friend_request', { p_boy: boyId, p_use_coins: useCoins }),

  boyInbox: () => rpc<Inbox>('boy_inbox'),
  answerQuestion: (questionId: string, path: string, durationMs: number) =>
    rpc<void>('answer_question', { p_question: questionId, p_path: path, p_duration_ms: durationMs }),
  declineQuestion: (questionId: string) => rpc<void>('decline_question', { p_question: questionId }),
  respondFriendRequest: (requestId: string, accept: boolean) =>
    rpc<{ status: string; friendship_id?: string }>('respond_friend_request', { p_request: requestId, p_accept: accept }),

  myChats: () => rpc<ChatList>('my_chats'),
  dismissAnswer: (questionId: string) => rpc<void>('dismiss_answer', { p_question: questionId }),
  chatState: (friendshipId: string) => rpc<ChatState>('chat_state', { p_friendship: friendshipId }),
  sendText: (friendshipId: string, body: string) => rpc<Message>('send_message', { p_friendship: friendshipId, p_body: body }),
  sendVoice: (friendshipId: string, path: string, durationMs: number) =>
    rpc<Message>('send_message', { p_friendship: friendshipId, p_voice_path: path, p_duration_ms: durationMs }),
  answerQotd: (friendshipId: string, answer: string) => rpc<ChatState>('answer_qotd', { p_friendship: friendshipId, p_answer: answer }),
  revealPhotos: (friendshipId: string) => rpc<ChatState>('reveal_photos', { p_friendship: friendshipId }),
  confirmBestFriend: (friendshipId: string) => rpc<ChatState>('confirm_best_friend', { p_friendship: friendshipId }),
  markLevelSeen: (friendshipId: string) => rpc<void>('mark_level_seen', { p_friendship: friendshipId }),
  requestPhoto: (friendshipId: string) => rpc<ChatState>('request_photo', { p_friendship: friendshipId }),
  respondPhotoRequest: (requestId: string, answer: 'photo' | 'photo_video' | 'declined') =>
    rpc<ChatState>('respond_photo_request', { p_request: requestId, p_answer: answer }),
  unlockMedia: (friendshipId: string) => rpc<ChatState>('unlock_media', { p_friendship: friendshipId }),
  partnerMedia: (friendshipId: string) => rpc<PartnerMedia>('partner_media', { p_friendship: friendshipId }),
  giveTags: (friendshipId: string, tags: string[]) => rpc<void>('give_tags', { p_friendship: friendshipId, p_tags: tags }),
  report: (friendshipId: string, reason: 'contact' | 'abuse' | 'fake' | 'money' | 'other', details: string, block: boolean) =>
    rpc<void>('report_user', { p_friendship: friendshipId, p_reason: reason, p_details: details, p_block: block }),
  /** Frame 12: report a boy from his profile, before any chat (a girl only). */
  reportProfile: (userId: string, reason: 'contact' | 'abuse' | 'fake' | 'money' | 'other', details: string, block: boolean) =>
    rpc<void>('report_profile', { p_user: userId, p_reason: reason, p_details: details, p_block: block }),
  blockUser: (userId: string) => rpc<void>('block_user', { p_user: userId }),
  unblockUser: (userId: string) => rpc<void>('unblock_user', { p_user: userId }),
  myBlocks: () => rpc<{ id: string; first_name: string | null; blocked_at: string }[]>('my_blocks'),
  myProfileStats: () => rpc<ProfileStats>('my_profile_stats'),
  setAllowPaidUnlock: (allow: boolean) => rpc<void>('set_allow_paid_unlock', { p_allow: allow }),
  /** Opens a one-hour window in which the user may delete their verification and chat files. */
  beginAccountDeletion: () => rpc<void>('begin_account_deletion'),
  deleteMyAccount: () => rpc<void>('delete_my_account'),
  reviewDetails: () => rpc<ReviewDetails>('my_review_details'),
  myInvite: () => rpc<Invite>('my_invite'),
  redeemInvite: (code: string) => rpc<Invite>('redeem_invite', { p_code: code }),
  markChatRead: (friendshipId: string) => rpc<void>('mark_chat_read', { p_friendship: friendshipId }),
  unreadCount: () => rpc<number>('my_unread_count'),

  wallet: () => rpc<Wallet>('my_wallet'),
  testBuyCoins: (pack: 'c50' | 'c110' | 'c300') => rpc<Wallet>('test_buy_coins', { p_pack: pack }),
  testSubscribe: (plan: 'premium' | 'plus') => rpc<Wallet>('test_subscribe', { p_plan: plan }),
  buyBoost: () => rpc<Wallet>('buy_boost'),

  adminQueue: () => rpc<AdminQueueItem[]>('admin_queue'),
  adminReview: (userId: string, approve: boolean, reason?: string) =>
    rpc<void>('admin_review', { p_user: userId, p_approve: approve, p_reason: reason }),
  adminReports: () => rpc<AdminReport[]>('admin_reports'),
  adminResolveReport: (reportId: string, action: 'ban' | 'dismiss') =>
    rpc<void>('admin_resolve_report', { p_report: reportId, p_action: action }),
  adminWaitlist: () => rpc<AdminCity[]>('admin_waitlist'),
  adminAdmitCity: (city: string) => rpc<number>('admin_admit_city', { p_city: city }),
};

// ---------------------------------------------------------------------------
// Signed URLs for media other users are allowed to see (storage RLS decides).
// ---------------------------------------------------------------------------

const urlCache = new Map<string, { url: string; expires: number }>();
const TTL = 3600;

/** Signed URL for one object, cached for most of its lifetime. Null if not allowed or missing. */
export async function signedUrl(bucket: Bucket, path: string | null | undefined): Promise<string | null> {
  if (!path || !supabase) return null;
  const key = `${bucket}/${path}`;
  const hit = urlCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, TTL);
  if (error || !data?.signedUrl) return null;
  urlCache.set(key, { url: data.signedUrl, expires: Date.now() + (TTL - 300) * 1000 });
  return data.signedUrl;
}
