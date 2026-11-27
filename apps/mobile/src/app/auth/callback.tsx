import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/providers/AuthProvider';

// OAuth redirect target (choosy://auth/callback, exp://…/--/auth/callback).
// Normally the auth session in signInWithGoogle() catches the redirect first.
// If Android also delivers it to the router, exchange the code here; the
// provider makes sure each code is exchanged only once.
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { completeSignIn } = useAuth();

  useEffect(() => {
    if (typeof code === 'string' && code) completeSignIn(code);
  }, [code, completeSignIn]);

  return <Redirect href="/" />;
}
