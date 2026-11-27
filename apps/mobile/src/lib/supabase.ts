import 'react-native-url-polyfill/auto';
import './crypto-polyfill';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { env } from './env';

// Only the URL and the anon (publishable) key may live in the app.
// The service role key never goes in apps/mobile.
// Never throws on import: when env is missing, `supabase` is null and the root
// layout shows ConfigErrorScreen instead.
const { supabaseUrl, supabaseAnonKey } = env;

export const missingEnvVars: string[] = [
  !supabaseUrl && 'EXPO_PUBLIC_SUPABASE_URL',
  !supabaseAnonKey && 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
].filter((v): v is string => !!v);

export const isSupabaseConfigured: boolean = missingEnvVars.length === 0;

// AsyncStorage on web needs `window`. During server rendering (Node) there is
// none, so the client runs without storage there instead of crashing the dev server.
const hasStorage = Platform.OS !== 'web' || typeof window !== 'undefined';

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        storage: hasStorage ? AsyncStorage : undefined,
        autoRefreshToken: hasStorage,
        persistSession: hasStorage,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null;

// From the Supabase React Native guide: refresh the session only while the app
// is in the foreground.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
