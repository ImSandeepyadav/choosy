import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Profile = Database['public']['Tables']['profiles']['Row'];

export const SIGN_IN_ERROR = "Couldn't sign you in. Please try again.";

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  /** True until the stored session is read and, if signed in, the profile has loaded once. */
  loading: boolean;
  error: string | null;
  /** True when signed in but the profile couldn't be loaded. */
  profileError: boolean;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  /** Exchanges a PKCE code once. Safe to call from both the auth session and the callback route. */
  completeSignIn: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type ProfileResult = { ok: true; profile: Profile } | { ok: false };

async function fetchProfile(uid: string): Promise<ProfileResult> {
  if (!supabase) return { ok: false };
  const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error || !data) {
    console.warn('Profile load failed:', error?.message ?? 'no row');
    return { ok: false };
  }
  return { ok: true, profile: data };
}

/** Expo Go: exp://<host>:<port>/--/auth/callback. Builds: choosy://auth/callback. */
export const authRedirectUrl = () => Linking.createURL('auth/callback');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  // User id whose profile load has finished (successfully or not).
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const exchanges = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    // Don't call other supabase methods inside this callback (supabase-js deadlock);
    // the profile loads in the effect below.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setSessionReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const applyProfile = useCallback((uid: string, result: ProfileResult) => {
    if (result.ok) {
      setProfile(result.profile);
      setProfileError(false);
    } else {
      setProfileError(true);
    }
    setProfileLoadedFor(uid);
  }, []);

  // A stale profile from a previous user is hidden by the id check in `value` below.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchProfile(userId).then((result) => {
      if (!cancelled) applyProfile(userId, result);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, applyProfile]);

  const refreshProfile = useCallback(async () => {
    if (userId) applyProfile(userId, await fetchProfile(userId));
  }, [userId, applyProfile]);

  const completeSignIn = useCallback((code: string) => {
    const pending = exchanges.current.get(code);
    if (pending) return pending;
    const run = (async () => {
      if (!supabase) return;
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      // Another path may already have signed in with this code.
      if (exchangeError) {
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          console.warn('Code exchange failed:', exchangeError.message);
          setError(SIGN_IN_ERROR);
        }
      }
    })();
    exchanges.current.set(code, run);
    return run;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    try {
      const redirectTo = authRedirectUrl();
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (oauthError || !data.url) throw oauthError ?? new Error('No OAuth URL');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      // Cancelled or dismissed: stay on Login quietly.
      if (result.type !== 'success') return;

      const { queryParams } = Linking.parse(result.url);
      const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
      if (!code) throw new Error(String(queryParams?.error_description ?? queryParams?.error ?? 'No code'));
      await completeSignIn(code);
    } catch (e) {
      console.warn('Google sign-in failed:', e instanceof Error ? e.message : e);
      setError(SIGN_IN_ERROR);
    }
  }, [completeSignIn]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      // Still clear the local session so the user isn't stuck.
      console.warn('Sign out failed:', signOutError.message);
      await supabase.auth.signOut({ scope: 'local' });
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const loading = !sessionReady || (userId !== null && profileLoadedFor !== userId);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile: userId && profile?.id === userId ? profile : null,
      loading,
      error,
      profileError: userId !== null && profileError,
      refreshProfile,
      signInWithGoogle,
      completeSignIn,
      signOut,
      clearError,
    }),
    [session, userId, profile, loading, error, profileError, refreshProfile, signInWithGoogle, completeSignIn, signOut, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
