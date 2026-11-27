import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, Screen } from '@/components';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { colors, fontFamily, space } from '@/theme';

// Design: "S9 Waitlist · let in". Shown once, when a boy is admitted.

export default function BoyWelcome() {
  const { refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);

  const done = async () => {
    setBusy(true);
    const { error } = supabase ? await supabase.rpc('mark_admission_seen') : { error: null };
    if (error) console.warn('mark_admission_seen failed:', error.message);
    // The routing guard moves to Requests once admission_seen is true.
    await refreshProfile();
    setBusy(false);
  };

  return (
    <Screen>
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon name="check" size={48} color={colors.positive} />
        </View>
        <AppText style={styles.title}>{"You're in!"}</AppText>
        <AppText style={styles.body}>
          {"Girls can now see your profile. When a girl sends a request or a question, it'll appear in Requests."}
        </AppText>
      </View>
      <View style={styles.footer}>
        <Button label="See requests" disabled={busy} onPress={done} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 8 },
  badge: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.positiveTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamily.display700, fontSize: 36, lineHeight: 40, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center' },
  footer: { paddingTop: space.md, paddingBottom: space.sm },
});
