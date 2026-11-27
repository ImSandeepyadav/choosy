import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';

/** Toast from the component sheet: "You got 30 welcome coins", once per user on this phone. */
export function useWelcomeToast() {
  const { session, profile } = useAuth();
  const toast = useToast();
  const uid = session?.user.id;
  const approved = profile?.verification_status === 'approved';

  useEffect(() => {
    if (!uid || !approved) return;
    const key = `choosy:welcome-toast:${uid}`;
    let cancelled = false;
    (async () => {
      try {
        if (await AsyncStorage.getItem(key)) return;
        const wallet = await api.wallet();
        const welcome = wallet.history.find((h) => h.reason === 'welcome');
        if (!welcome || cancelled) return;
        toast(`You got ${welcome.delta} welcome coins`);
        await AsyncStorage.setItem(key, '1');
      } catch {
        // Not important enough to surface.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, approved, toast]);
}
