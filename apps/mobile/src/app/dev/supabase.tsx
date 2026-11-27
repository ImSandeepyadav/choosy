import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { env, projectRefFromUrl } from '@/lib/env';
import { colors, radius, space } from '@/theme';

// Reads env directly instead of using the shared client, so it can report a
// missing or wrong URL / key on its own.

type Result = { ok: true } | { ok: false; error: string };

async function checkHealth(): Promise<Result> {
  const { supabaseUrl, supabaseAnonKey } = env;
  const missing = [!supabaseUrl && 'EXPO_PUBLIC_SUPABASE_URL', !supabaseAnonKey && 'EXPO_PUBLIC_SUPABASE_ANON_KEY'].filter(
    Boolean,
  );
  if (missing.length) {
    return { ok: false, error: `Missing env: ${missing.join(', ')} (apps/mobile/.env)` };
  }
  try {
    const res = await fetch(`${supabaseUrl!.replace(/\/+$/, '')}/auth/v1/health`, {
      headers: { apikey: supabaseAnonKey! },
    });
    if (res.ok) return { ok: true };
    const body = await res.text();
    return { ok: false, error: `HTTP ${res.status}: ${body || res.statusText}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export default function SupabaseCheck() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  if (!__DEV__) return <Redirect href="/" />;

  const ref = projectRefFromUrl(env.supabaseUrl);

  const onCheck = async () => {
    setChecking(true);
    setResult(await checkHealth());
    setChecking(false);
  };

  return (
    <Screen edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.card}>
        <AppText variant="label" color="textSecondary">
          URL
        </AppText>
        <AppText selectable>{env.supabaseUrl || '(empty)'}</AppText>
        <AppText variant="label" color={ref ? 'positive' : 'danger'}>
          {ref ? `Project ref: ${ref}` : 'No project ref found in the URL'}
        </AppText>
      </View>

      <Button label={checking ? 'Checking…' : 'Run check'} disabled={checking} onPress={onCheck} />

      {result && (
        <AppText variant="bodyStrong" color={result.ok ? 'positive' : 'danger'} selectable>
          {result.ok ? 'Supabase: OK' : `Supabase: error\n${result.error}`}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: space.lg, gap: space.lg },
  card: {
    gap: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
  },
});
