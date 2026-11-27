import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DevMenuLink, VoicePlayer } from '@/components';
import { authRedirectUrl, useAuth } from '@/providers/AuthProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "01 Login" in design/html/Choosy Prototype (English).html.

export default function Login() {
  const { signInWithGoogle, error, clearError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const router = useRouter();

  const onGoogle = async () => {
    setSigningIn(true);
    await signInWithGoogle();
    setSigningIn(false);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.top} bounces={false}>
        <Text style={styles.logo}>Choosy</Text>
        <Text style={styles.headline}>Here, the girl chooses.</Text>
        <Text style={styles.lead}>Voice first, then talk, then friendship. No boy can message first.</Text>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Hear the voice first</Text>
          <Text style={styles.cardQuote}>{"\"What do your friends remember you for?\""}</Text>
          {/* A sample answer so people hear what voice-first means before signing in. */}
          <VoicePlayer uri={LOGIN_SAMPLE} seconds={17} />
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          accessibilityState={{ disabled: signingIn, busy: signingIn }}
          disabled={signingIn}
          onPress={() => {
            clearError();
            onGoogle();
          }}
          style={({ pressed }) => [styles.google, pressed && styles.googlePressed, signingIn && styles.googleBusy]}>
          {signingIn ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <View style={styles.gBadge}>
                <Text style={styles.gText}>G</Text>
              </View>
              <Text style={styles.googleLabel}>Continue with Google</Text>
            </>
          )}
        </Pressable>

        {/* Dev only: the exact redirect sent to Supabase, to match against its Redirect URLs list. */}
        {__DEV__ && (
          <Text selectable style={styles.devRedirect}>
            Redirect: {authRedirectUrl()}
          </Text>
        )}

        {error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}

        <Text style={styles.legal}>
          18+ only. By continuing, you agree to our{' '}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/legal/terms')}>
            Terms
          </Text>{' '}
          and{' '}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/legal/privacy')}>
            Privacy
          </Text>
          .
        </Text>

        {__DEV__ && <DevMenuLink color="purpleTint" />}
      </View>

    </SafeAreaView>
  );
}

// Placeholder recording (text-to-speech) until a real one is recorded; see docs/backlog.md.
const LOGIN_SAMPLE = require('@/assets/audio/login-sample.m4a');

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary },
  top: { flexGrow: 1, paddingTop: 40, paddingHorizontal: 28, gap: 24, paddingBottom: space.xxl },
  logo: { fontFamily: fontFamily.display800, fontSize: 30, lineHeight: 36, color: colors.accent },
  headline: {
    fontFamily: fontFamily.display700,
    fontSize: 52,
    lineHeight: 52,
    letterSpacing: -1.04,
    color: colors.surface,
  },
  lead: { fontFamily: fontFamily.body500, fontSize: 18, lineHeight: 27, color: colors.purpleTint },
  card: { marginTop: 8, backgroundColor: colors.surface, borderRadius: 24, padding: 18, gap: 12 },
  cardLabel: { fontFamily: fontFamily.body600, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  cardQuote: { fontFamily: fontFamily.display600, fontSize: 18, lineHeight: 23, color: colors.ink },
  bottom: { paddingHorizontal: 28, paddingBottom: 12, gap: 16 },
  google: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  googlePressed: { backgroundColor: colors.purpleTint },
  googleBusy: { opacity: 0.85 },
  gBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gText: { fontFamily: fontFamily.body700, fontSize: 15, lineHeight: 18, color: colors.primary },
  googleLabel: { fontFamily: fontFamily.body600, fontSize: 17, lineHeight: 22, color: colors.ink },
  devRedirect: { fontFamily: fontFamily.body400, fontSize: 12, lineHeight: 16, color: colors.purpleTint, textAlign: 'center' },
  error: { fontFamily: fontFamily.body600, fontSize: 14, lineHeight: 20, color: colors.accent, textAlign: 'center' },
  legal: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 19.5, color: colors.purpleTint, textAlign: 'center' },
  legalLink: { fontFamily: fontFamily.body700, color: colors.surface, textDecorationLine: 'underline' },
});
