import { useRouter, useSegments, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { stepHref, type OnboardingStep, type Role } from '@/lib/onboarding';
import type { Profile } from '@/providers/AuthProvider';

// Routing guard (Module 2a). Rules 1, 2 and 4 (config error, loading, banned)
// are full-screen overlays in the root layout; this file handles the routes.

/** `allowed` is a route prefix; `except` lists second segments that don't count (gate screens). */
type Destination = { key: string; href: Href; allowed: string[]; except?: string[] };

const LOGIN: Destination = { key: 'login', href: '/(auth)/login', allowed: ['(auth)', 'login'] };
const ROLE: Destination = { key: 'role', href: '/(auth)/role', allowed: ['(auth)', 'role'] };
const NOTIFICATIONS: Destination = { key: 'notifications', href: '/(onboarding)/notifications', allowed: ['(onboarding)', 'notifications'] };
const BOY_WAITLIST: Destination = { key: 'boy-waitlist', href: '/(boy)/waitlist', allowed: ['(boy)', 'waitlist'] };
const BOY_WELCOME: Destination = { key: 'boy-welcome', href: '/(boy)/welcome', allowed: ['(boy)', 'welcome'] };
const GIRL_HOME: Destination = { key: 'girl-home', href: '/(girl)/(tabs)/dhundo', allowed: ['(girl)'] };
const BOY_HOME: Destination = {
  key: 'boy-home',
  href: '/(boy)/(tabs)/requests',
  allowed: ['(boy)'],
  except: ['waitlist', 'welcome'],
};

/** Onboarding (Module 2b): lands on the current step, but any step of the same role is allowed so Back works. */
function onboarding(role: Role, step: OnboardingStep): Destination {
  return { key: `${role}-onboarding-${step}`, href: stepHref(role, step), allowed: ['(onboarding)', role] };
}

/** Rules 3 and 5–10, in order. Returns null while there is nothing to route on. */
export function destinationFor(signedIn: boolean, profile: Profile | null): Destination | null {
  if (!signedIn) return LOGIN;
  if (!profile || profile.is_banned || profile.deleting_at) return null;
  if (profile.role === null) return ROLE;
  if (profile.onboarding_step !== 'done') return onboarding(profile.role, profile.onboarding_step);
  if (!profile.notifications_prompted) return NOTIFICATIONS;
  if (profile.role === 'girl') return GIRL_HOME;
  if (profile.waitlist_status === 'admitted') return profile.admission_seen ? BOY_HOME : BOY_WELCOME;
  // 'waiting', and also 'not_applicable', which a boy should never have.
  return BOY_WAITLIST;
}

let devPreview = false;
/** Dev menu only: lets the next navigation skip the guard until the auth state changes. */
export function startDevPreview() {
  if (__DEV__) devPreview = true;
}

const startsWith = (segments: string[], prefix: string[]) => prefix.every((p, i) => segments[i] === p);

// Screens both apps open on top of their tabs (chat, coins, report…). Allowed once a user is home.
const SHARED = new Set([
  'chat',
  'coins',
  'plan',
  'report',
  'tags',
  'media',
  'level-up',
  'safety',
  'blocked',
  'admin',
  'edit-profile',
  're-record',
  'delete-account',
]);
// Open from anywhere, signed in or not (Login links to them).
const ALWAYS = new Set(['legal']);
const HOME_KEYS = new Set(['girl-home', 'boy-home']);

export function useRoutingGuard(enabled: boolean, signedIn: boolean, profile: Profile | null) {
  const router = useRouter();
  const segments = useSegments() as string[];
  const lastKey = useRef<string | null>(null);
  const dest = enabled ? destinationFor(signedIn, profile) : null;

  useEffect(() => {
    if (!dest) return;
    const stateChanged = lastKey.current !== dest.key;
    lastKey.current = dest.key;
    if (stateChanged) devPreview = false;

    // The OAuth callback route handles itself and then redirects to '/'.
    if (segments[0] === 'auth') return;
    if (__DEV__ && segments[0] === 'dev') {
      devPreview = false;
      return;
    }
    if (__DEV__ && devPreview) return;
    if (ALWAYS.has(segments[0])) return;
    if (HOME_KEYS.has(dest.key) && SHARED.has(segments[0])) return;
    // Waitlisted boys can retake a rejected selfie or intro, and still manage their account.
    if (dest.key === 'boy-waitlist' && ['re-record', 'delete-account', 'coins'].includes(segments[0])) return;
    const inside = startsWith(segments, dest.allowed) && !dest.except?.includes(segments[1]);
    if (!inside) router.replace(dest.href);
  }, [dest, segments, router]);
}
