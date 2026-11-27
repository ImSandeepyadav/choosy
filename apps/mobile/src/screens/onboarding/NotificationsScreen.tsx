import { useState } from 'react';
import { AppState, PermissionsAndroid, Platform, StyleSheet, Text, View } from 'react-native';

import { AppText, Button, Icon, Screen } from '@/components';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "04b Notifications · girl" and "08b Notifications · boy". Shown once after onboarding.
// D-014: only the Android permission for now. Push tokens come with the dev build (Module 8).

const copy = {
  girl: {
    body: "We'll tell you right away when a boy accepts your request or answers by voice.",
    sample: 'Rohit answered your question',
    sampleNote: 'Voice reply · 0:24',
  },
  boy: {
    body: "We'll tell you when a girl sends a request or a question, and when you're let in from the waitlist.",
    sample: 'Priya sent you a question',
    sampleNote: '"What do you do on weekends?"',
  },
} as const;

/**
 * Asks for POST_NOTIFICATIONS. In Expo Go the request's promise never settles, so this also
 * resolves when the app becomes active again after the system dialog (or after 30 s).
 */
function requestNotificationPermission(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    let left = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) done();
    });
    const timer = setTimeout(done, 30000);
    function done() {
      if (settled) return;
      settled = true;
      sub.remove();
      clearTimeout(timer);
      resolve();
    }
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).then(done, (e) => {
      console.warn('Notification permission request failed:', e);
      done();
    });
  });
}

export function NotificationsScreen() {
  const { profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const c = copy[profile?.role ?? 'girl'];

  const finish = async (ask: boolean) => {
    setBusy(true);
    if (ask && Platform.OS === 'android' && Number(Platform.Version) >= 33) await requestNotificationPermission();
    const { error } = supabase ? await supabase.rpc('mark_notifications_prompted') : { error: null };
    if (error) console.warn('mark_notifications_prompted failed:', error.message);
    // The routing guard moves on once notifications_prompted is true.
    await refreshProfile();
    setBusy(false);
  };

  return (
    <Screen>
      <View style={styles.center}>
        <View style={styles.bell}>
          <Icon name="bell" size={52} color={colors.primary} strokeWidth={1.8} />
        </View>
        <AppText style={styles.title}>{"Don't miss a reply"}</AppText>
        <AppText style={styles.body}>{c.body}</AppText>
        <View style={styles.sample} accessible accessibilityLabel={`Example notification: ${c.sample}`}>
          <View style={styles.appIcon}>
            <Text style={styles.appIconText}>C</Text>
          </View>
          <View style={styles.sampleText}>
            <AppText variant="small" color="textSecondary" style={styles.regular}>
              Choosy · now
            </AppText>
            <AppText variant="bodyStrong">{c.sample}</AppText>
            <AppText variant="caption" color="textSecondary">
              {c.sampleNote}
            </AppText>
          </View>
        </View>
      </View>
      <View style={styles.footer}>
        <Button label="Turn on notifications" disabled={busy} onPress={() => finish(true)} />
        <Button label="Not now" variant="text" size={48} disabled={busy} onPress={() => finish(false)} style={styles.notNow} />
        <AppText variant="small" color="textSecondary" style={styles.hint}>
          Android will ask for permission next. Change it anytime in settings.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 8 },
  bell: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center' },
  sample: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  appIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  appIconText: { fontFamily: fontFamily.display800, fontSize: 18, color: colors.accent },
  sampleText: { flex: 1, gap: 2 },
  regular: { fontFamily: fontFamily.body400 },
  footer: { paddingTop: space.md, paddingBottom: space.sm, gap: 6 },
  notNow: { alignSelf: 'stretch' },
  hint: { fontFamily: fontFamily.body400, textAlign: 'center' },
});
