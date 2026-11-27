import { useCallback, useState } from 'react';

import { api } from '@/lib/api';
import { deleteAllMyFiles } from '@/lib/media';
import { errorMessage } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

/**
 * Deletes the signed-in account (D-022). begin_account_deletion locks the account and ends its
 * chats (one-way), the user's files go next, then delete_my_account removes the auth user and,
 * through foreign keys, every row about them. Safe to run again if an earlier try stopped.
 */
export function useDeleteAccount() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (): Promise<boolean> => {
    const uid = session?.user.id;
    if (!uid || !supabase) return false;
    setBusy(true);
    setError(null);
    try {
      await api.beginAccountDeletion();
      await deleteAllMyFiles(uid);
      await api.deleteMyAccount();
      // The user no longer exists, so only the local session needs clearing.
      await supabase.auth.signOut({ scope: 'local' });
      return true;
    } catch (e) {
      console.warn('Account deletion failed:', e);
      setError(errorMessage(e));
      setBusy(false);
      return false;
    }
  }, [session]);

  return { busy, error, run };
}
