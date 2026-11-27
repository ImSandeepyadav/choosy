import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';

let channelSeq = 0;

/**
 * Calls `onChange` (debounced) whenever a message the user can see is inserted, or a
 * friendship of theirs changes. Realtime applies RLS, so only the user's own chats arrive.
 */
export function useMessageEvents(onChange: () => void) {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fire = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 300);
    };
    const channel = client
      .channel(`message-events-${++channelSeq}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, fire)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friendships' }, fire)
      .subscribe();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && fire());
    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
      client.removeChannel(channel);
    };
  }, []);
}

/** Total unread messages across active chats, for the Chats tab badge. */
export function useUnreadCount() {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    api.unreadCount().then(setCount).catch(() => {});
  }, []);
  useFocusEffect(load);
  useMessageEvents(load);
  return count;
}
