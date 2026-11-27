import { useNetInfo } from '@react-native-community/netinfo';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useRoutingGuard } from '@/navigation/guard';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { BannedScreen } from '@/screens/BannedScreen';
import { ConfigErrorScreen } from '@/screens/ConfigErrorScreen';
import { FinishDeletionScreen } from '@/screens/FinishDeletionScreen';
import { LoadingScreen } from '@/screens/LoadingScreen';
import { OfflineScreen } from '@/screens/OfflineScreen';
import { ProfileErrorScreen } from '@/screens/ProfileErrorScreen';
import { colors, fontAssets, typography } from '@/theme';

// Keep the native splash up until our fonts are ready.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (fontError) console.warn('Font load failed, falling back to system font:', fontError);
    if (ready) SplashScreen.hideAsync();
  }, [ready, fontError]);

  if (!ready) return null;

  // Guard rule 1.
  if (!isSupabaseConfigured) {
    return (
      <>
        <StatusBar style="dark" />
        <ConfigErrorScreen />
      </>
    );
  }

  return (
    <AuthProvider>
      <ToastProvider>
        <RootNavigator />
      </ToastProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, profile, loading, profileError } = useAuth();
  // isInternetReachable is null while unknown; only a definite "offline" shows S13.
  const { isConnected } = useNetInfo();
  useRoutingGuard(!loading, !!session, profile);

  // Guard rules 2 and 4 cover the navigator instead of replacing it, so the
  // Stack stays mounted and the guard can navigate as soon as they clear.
  let overlay: ReactNode = null;
  if (isConnected === false) overlay = <OfflineScreen />;
  else if (loading) overlay = <LoadingScreen />;
  else if (session && profile?.deleting_at) overlay = <FinishDeletionScreen />;
  else if (session && profile?.is_banned) overlay = <BannedScreen />;
  else if (session && !profile && profileError) overlay = <ProfileErrorScreen />;

  return (
    <>
      <StatusBar style={loading ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // Screens draw their own headers from the design; only the dev screens use this one.
          headerShown: false,
          headerStyle: { backgroundColor: colors.ground },
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          headerTitleStyle: { fontFamily: typography.headline.fontFamily, fontSize: 20 },
          contentStyle: { backgroundColor: colors.ground },
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
        <Stack.Screen name="(girl)" options={{ headerShown: false }} />
        <Stack.Screen name="(boy)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="dev/index" options={{ title: 'Dev menu', headerShown: true }} />
        <Stack.Screen name="dev/components" options={{ title: 'Components', headerShown: true }} />
        <Stack.Screen name="dev/supabase" options={{ title: 'Supabase check', headerShown: true }} />
      </Stack>
      {overlay && <View style={[StyleSheet.absoluteFill, styles.overlay]}>{overlay}</View>}
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: colors.ground },
});
