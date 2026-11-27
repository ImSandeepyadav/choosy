import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import type { ReviewStatus } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

export type ItemStatus = ReviewStatus | 'missing';

export type ReviewState = {
  selfie: ItemStatus;
  voice: ItemStatus;
  video: ItemStatus;
  /** Boys waiting: 1 = next in. Null otherwise. */
  waitlistPosition: number | null;
  /** All submitted items are approved. */
  allApproved: boolean;
  /** Rejection reasons by item, when the team gave one. */
  reasons: { selfie: string | null; voice: string | null; video: string | null };
};

const latestStatus = async (table: 'voice_intros' | 'video_intros', uid: string): Promise<ItemStatus> => {
  if (!supabase) return 'missing';
  const { data } = await supabase.from(table).select('status').eq('user_id', uid).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data?.status ?? 'missing';
};

/**
 * Review progress for the signed-in user (frames 09, S7, S8). Refreshes the profile and
 * these statuses whenever the screen gains focus or the app returns to the foreground,
 * so an approval or waitlist admission shows up without a restart.
 */
export function useReviewStatus() {
  const { session, profile, refreshProfile } = useAuth();
  const uid = session?.user.id;
  const boy = profile?.role === 'boy';
  const [state, setState] = useState<Omit<ReviewState, 'selfie' | 'allApproved'>>({
    voice: 'missing',
    video: 'missing',
    waitlistPosition: null,
    reasons: { selfie: null, voice: null, video: null },
  });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!uid || !supabase) return;
    const details = await api.reviewDetails().catch(() => null);
    const reasons = {
      selfie: details?.selfie?.status === 'rejected' ? (details.selfie.reason ?? null) : null,
      voice: details?.voice?.status === 'rejected' ? (details.voice.reason ?? null) : null,
      video: details?.video?.status === 'rejected' ? (details.video.reason ?? null) : null,
    };
    if (!boy) {
      setState((s) => ({ ...s, reasons }));
      return;
    }
    const [voice, video, position] = await Promise.all([
      latestStatus('voice_intros', uid),
      latestStatus('video_intros', uid),
      supabase.rpc('my_waitlist_position'),
    ]);
    setState({ voice, video, waitlistPosition: position.data ?? null, reasons });
  }, [uid, boy]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshProfile(), load()]);
    setRefreshing(false);
  }, [refreshProfile, load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const v = profile?.verification_status;
  const selfie: ItemStatus = v === 'approved' || v === 'pending' || v === 'rejected' ? v : 'missing';
  const items = boy ? [selfie, state.voice, state.video] : [selfie];
  const review: ReviewState = { ...state, selfie, allApproved: items.every((s) => s === 'approved') };
  return { review, refresh, refreshing };
}

export function statusLabel(status: ItemStatus): string {
  switch (status) {
    case 'approved':
      return 'Done';
    case 'pending':
      return 'In review';
    case 'rejected':
      return 'Needs a retake';
    default:
      return 'Not added';
  }
}
