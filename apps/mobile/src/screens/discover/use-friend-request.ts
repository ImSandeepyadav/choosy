import { useRouter } from 'expo-router';
import { useState } from 'react';

import { api } from '@/lib/api';
import { errorCode, errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';

/**
 * Sends a friend request (frames 10, 12). On success opens "Sent" (14); when today's free
 * requests are used up opens the daily-limit sheet (S2) instead.
 */
export function useFriendRequest(onDone?: () => void) {
  const router = useRouter();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const send = async (boyId: string, name: string, useCoins = false) => {
    setBusyId(boyId);
    try {
      const res = await api.sendFriendRequest(boyId, useCoins);
      onDone?.();
      const left = Math.max(0, res.requests_per_day - res.requests_today);
      router.push({ pathname: '/(girl)/sent', params: { name, left: String(left) } });
      return true;
    } catch (e) {
      const code = errorCode(e);
      if (code === 'DAILY_REQUEST_LIMIT') {
        router.push({ pathname: '/(girl)/limit', params: { boy: boyId, name } });
      } else {
        toast(errorMessage(e));
      }
      return false;
    } finally {
      setBusyId(null);
    }
  };

  return { send, busyId };
}
