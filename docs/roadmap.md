# Choosy roadmap

`docs/spec.md` and `docs/design-brief.md` were never added to the repo, so this file is the build plan. It is derived from the English prototype (`design/html/Choosy Prototype (English).html`, frames 01–34 and states S1–S14). Frame numbers below refer to that file.

The product in one line: a voice-first friendship app for Delhi NCR where only the girl can start anything. A boy can accept, decline or answer; nothing lets him message first.

## Rules every module keeps

- The girl always makes the first move. No boy-initiated chat, ever.
- At most 3 new friendships (Level 1–2) per boy at a time. When his slots are full he is hidden from feeds (S4).
- Photos are blurred for everyone until the owner says yes, the friendship reaches Level 3, or (for boys who opt in) a girl pays coins.
- Numbers, Insta IDs and links are blocked in chat until Level 4.
- Coins can only be spent on Choosy features. They can't be sent to anyone or cashed out.
- Levels, badges and tags can't be bought.
- Everything is enforced in the database (RLS, triggers, RPCs), not only in the app.

## Free limits (from frames 10, 13, 16 and S2)

| | Free | Premium (girl, ₹99/month) |
|---|---|---|
| Friend requests per day | 5 | 10 |
| Questions per day | 1 | 5 |
| Extra request | 10 coins | 10 coins |
| Filters | Purpose, area, language | All, plus "Trusted only" |
| Monthly coins | — | 50 |

Boys: Boost is 40 coins for 24 hours (paused while slots are full). Plus is ₹149/month: one Boost a week, up to 3 voice intros, weekly report. Welcome coins: 30 once verification completes. Invite: 50 coins each once the friend is verified.

## Modules

| Module | Scope | Frames | Status |
|---|---|---|---|
| 1 | Expo app, design tokens, components, tab shells, worker `/health` | Components sheet | Done |
| 2a | Google login, role (once only), profiles table, routing guard | 01, 02 | Done |
| **2b** | **Onboarding.** Girl: live selfie + 10-second video selfie, profile (name, date of birth, area, city, looking for, photos, optional profile video). Boy: live selfie, profile (photos 3–5, good friend for, paid-unlock opt-in), voice intro (20 s), video intro (15 s). Notification prompt. Boy waitlist with position. Review states. Storage buckets and review tables. | 03–09, 04b, 08b, S7, S8, S9 | Done |
| 3 | **Discover (girl).** Feed of admitted, approved boys with voice intros; filters; boy profile; send a question (pick or write); friend request; daily limits; empty feed. Signed media URLs and blurred photo variants (worker). | 10–14, S1, S2 | Done |
| 4 | **Requests (boy).** Requests list, accept, decline with 5-second undo, voice reply to questions, friendship slots, "girls viewed you" count. Boy chats list. | 28, 28b, 29, 30b, S4 | Done |
| 5 | **Chat and the friendship ladder.** Realtime text chat, icebreakers, Question of the day (3 states), levels 1–5 with active days, voice notes from Level 2, Reveal at Level 3, contact blocking until Level 4, photo request and reply with 7-day cooldown, level-up screen, tags, report and block, safety tips. | 18–27, 31, 32, S5, S6, S10–S12 | Done |
| 6 | **Coins and subscriptions.** Coin ledger, welcome and invite coins, photo/video unlock (25 coins), extra request, Boost, Premium, Plus. Google Play Billing in test mode first (D-005). | 15–16b, 22, 23, 30, 33–34c, S3 | Done (test-mode purchases, D-017) |
| 7 | **Admin.** Review queue for verifications, voice and video intros; reports; waitlist admission (3 boys per verified girl per city); bans. | — | Done (in-app team screen, D-018) |
| 8 | **Launch polish.** Push notifications (needs a dev build, not Expo Go), offline and loading states, tab bar pill style, analytics, pilot APK through EAS internal distribution (D-001). | S13, S14 | Partly done: S13, S14, the tab bar pill, unread badges, account deletion (D-022), invites (D-024), languages and Plus multi-intro (D-026), rate limits, legal screens and the app icon are in. Push and the APK need a dev build and Manoj's Expo account; analytics is open |

Reviews, reports and waitlist admission happen in the app's team screen (Profile → Review queue), open to profiles with `is_admin` (D-018). The SQL helper in the README still works.
