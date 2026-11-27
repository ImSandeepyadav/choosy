// Public env only. EXPO_PUBLIC_ vars are inlined into the bundle, so nothing secret may go here.
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
};

/** Project ref from a hosted Supabase URL (https://<ref>.supabase.co), or null. */
export function projectRefFromUrl(url: string | undefined): string | null {
  // Regex, not new URL(): React Native's built-in URL has no .hostname.
  const match = url?.trim().match(/^https:\/\/([a-z0-9]{20})\.supabase\.(co|in)\/?$/);
  return match ? match[1] : null;
}
