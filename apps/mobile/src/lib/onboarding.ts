import type { Href } from 'expo-router';

import type { Database } from './database.types';

// Onboarding constants (Module 2b). Keys here must match the check constraints in
// supabase/migrations/*_onboarding.sql.

export type Role = Database['public']['Enums']['user_role'];
export type OnboardingStep = Database['public']['Enums']['onboarding_step'];
export type ReviewStatus = Database['public']['Enums']['review_status'];

/** D-012: Delhi NCR pilot. */
export const CITIES = ['Delhi', 'Gurugram', 'Noida', 'Faridabad', 'Ghaziabad'] as const;

/** Girl: "Looking for" (frame 04). */
export const LOOKING_FOR = [
  { key: 'new_city', label: 'Friends in a new city' },
  { key: 'gym', label: 'Gym buddy' },
  { key: 'trip', label: 'Trip partner' },
  { key: 'chatting', label: 'Just chatting' },
] as const;

/** Boy: "What are you a good friend for?" (frame 06). */
export const GOOD_FOR = [
  { key: 'gym', label: 'Gym partner' },
  { key: 'trek', label: 'Trek planner' },
  { key: 'study', label: 'Study help' },
  { key: 'listener', label: 'Good listener' },
] as const;

/** Voice intro prompts (frame 07). The first one is the design's. */
export const VOICE_QUESTIONS = [
  'What do your friends remember you for?',
  "A trip you'll always remember?",
  'What does your perfect weekend look like?',
  "What's something you're learning right now?",
  'What makes you laugh every time?',
  'Which food could you eat every day?',
  'What do you do when a friend is having a bad day?',
] as const;

/** Languages (frame 11 Filters). Keys match profiles_languages_check. */
export const LANGUAGES = [
  { key: 'hindi', label: 'Hindi' },
  { key: 'english', label: 'English' },
  { key: 'punjabi', label: 'Punjabi' },
] as const;

const labelOf = (list: readonly { key: string; label: string }[], key: string) => list.find((t) => t.key === key)?.label ?? key;
export const goodForLabel = (key: string) => labelOf(GOOD_FOR, key);
export const lookingForLabel = (key: string) => labelOf(LOOKING_FOR, key);

export const PHOTO_LIMITS: Record<Role, { min: number; max: number }> = {
  girl: { min: 1, max: 4 },
  boy: { min: 3, max: 5 },
};

export const VOICE_MAX_SECONDS = 20;
export const VIDEO_INTRO_MAX_SECONDS = 15;
export const VIDEO_SELFIE_SECONDS = 10;
/** Shorter recordings are rejected by the database (duration_ms >= 3000). */
export const MIN_RECORDING_SECONDS = 3;

const STEPS: Record<Role, OnboardingStep[]> = {
  girl: ['verify', 'profile'],
  boy: ['verify', 'profile', 'voice', 'video'],
};

export function stepsFor(role: Role) {
  return STEPS[role];
}

export function stepHref(role: Role, step: OnboardingStep): Href {
  const steps = STEPS[role];
  const s = steps.includes(step) ? step : steps[steps.length - 1];
  return `/(onboarding)/${role}/${s}` as Href;
}

export function previousStep(role: Role, step: OnboardingStep): OnboardingStep | null {
  const steps = STEPS[role];
  const i = steps.indexOf(step);
  return i > 0 ? steps[i - 1] : null;
}

export function nextStep(role: Role, step: OnboardingStep): OnboardingStep | null {
  const steps = STEPS[role];
  const i = steps.indexOf(step);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
}

/** "14032002" or "14/03/2002" → "14/03/2002" while typing. */
export function maskDob(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "DD/MM/YYYY" → "YYYY-MM-DD", or null when it isn't a real date. */
export function parseDob(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** "YYYY-MM-DD" → "DD/MM/YYYY". */
export function formatDob(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function ageOn(isoDob: string, today = new Date()): number {
  const [y, m, d] = isoDob.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}

/** Problem with a date of birth, or null if it's fine. Mirrors D-004 in the database. */
export function dobProblem(text: string): string | null {
  const iso = parseDob(text);
  if (!iso) return 'Enter your date of birth as DD/MM/YYYY.';
  if (iso < '1940-01-01') return 'Check the year of your date of birth.';
  if (ageOn(iso) < 18) return 'Choosy is for people 18 and over.';
  return null;
}

const RPC_ERRORS: Record<string, string> = {
  SELFIE_MISSING: "Your selfie didn't upload. Please try again.",
  VIDEO_SELFIE_MISSING: "Your video selfie didn't upload. Please try again.",
  PHOTOS_REQUIRED: 'Add the required photos first.',
  TAGS_REQUIRED: 'Pick at least one.',
  INVALID_NAME: 'Enter your first name.',
  INVALID_AREA: 'Enter your area.',
  INVALID_BIRTH_DATE: 'Check your date of birth.',
  UNDERAGE: 'Choosy is for people 18 and over.',
  MEDIA_NOT_UPLOADED: "The upload didn't finish. Please try again.",
  TOO_MANY_PHOTOS: "You've added the most photos allowed.",
  NOT_VERIFIED: 'You can send requests after verification.',
  DAILY_QUESTION_LIMIT: "You've used today's free questions.",
  DAILY_REQUEST_LIMIT: "You've used all your requests today.",
  NOT_ENOUGH_COINS: 'Not enough coins.',
  SLOTS_FULL: 'His new-friendship slots are full right now.',
  CONTACT_INFO: 'Numbers, Insta IDs and links stay blocked until Level 4.',
  QUESTION_PENDING: 'You already sent him a question. Wait for his answer.',
  REQUEST_EXISTS: 'You already sent him a request.',
  ALREADY_FRIENDS: "You're already chatting.",
  NOT_AVAILABLE: "This profile isn't available any more.",
  CHAT_CLOSED: 'This chat is closed.',
  VOICE_LOCKED: 'Voice notes open at Level 2.',
  COOLDOWN: 'You can ask again later.',
  REQUEST_PENDING: 'Your request is still waiting for her answer.',
  NEEDS_HER_YES: 'Her photo opens only after she says yes.',
  ALREADY_OPEN: 'Already open.',
  ALREADY_ANSWERED: 'Already answered.',
  PREMIUM_REQUIRED: 'This filter is part of Premium.',
  PAYMENTS_UNAVAILABLE: "Purchases aren't available yet.",
  ADMINS_ONLY: 'Only the Choosy team can do this.',
  LEVEL_TOO_LOW: 'This opens at a higher level.',
  BOOST_NOT_AVAILABLE: 'Boost opens once you are in.',
  INVALID_QUESTION: 'Write a question of 5 to 140 characters.',
  SLOW_DOWN: "You're sending too fast. Wait a minute and try again.",
  INVALID_INVITE: "That invite code doesn't exist.",
  ALREADY_INVITED: "You've already used an invite code.",
  TOO_LATE_FOR_INVITE: 'Invite codes work only before your verification is complete.',
  BANNED: 'Your account has been suspended.',
  ACCOUNT_CLOSING: 'Your account is being deleted.',
};

/** The RPC error code (e.g. 'DAILY_REQUEST_LIMIT'), or null. */
export function errorCode(error: unknown): string | null {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : '';
  const m = /\b([A-Z][A-Z_]{3,})\b/.exec(message);
  return m ? m[1] : null;
}

/** User-facing message for an RPC or upload error. */
export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : '';
  for (const code of Object.keys(RPC_ERRORS)) {
    if (message.includes(code)) return RPC_ERRORS[code];
  }
  if (/network|fetch/i.test(message)) return 'No internet. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}
