# Choosy backlog

Known gaps carried forward. Each item names the module that should pick it up.

| Item | From | Fix in |
|---|---|---|
| BACK after cancelling Google sign-in lands on Expo Go's home, not Choosy (Expo Go only; T4 in the Module 2a test run). Re-check in the first dev build; if it persists, pass `createTask: false` to `openAuthSessionAsync`. | Module 2a | Module 8 |
| Uploaded media isn't checked server-side (face match, length, content). Only size and type limits apply. | Module 2b | Module 7 (worker) |
| Real payments: Google Play Billing for coins, Premium and Plus, with server-side purchase verification; then turn off `app_config.test_payments` (D-017). | Module 6 | Needs Play Console |
| Push notifications (request accepted, voice answer, waitlist "You're in!", new message). Needs a dev build; Expo Go can't receive remote push on Android (D-014). | Module 8 | Module 8 |
| Older test photos have no blurred copy, so they show the illustrated placeholder to others. Re-adding a photo creates the copy. | Module 3 | — |
| In Expo Go the floating dev-menu button sits over the top-right of screens (the chat ⋯ button). Not present in real builds. | Module 5 | — |
| Pilot APK through EAS internal distribution needs an Expo account login (D-001). | Module 8 | Manoj |
| Google Play's account deletion form needs a **web URL** where people can ask for deletion without the app. Host a simple page (or a form) that reaches the team; deletion itself already works in the app (D-022). | Completion pass | Manoj (before the Play listing) |
| Lawyer review of `docs/legal/terms.md` and `privacy.md`, including how long safety records (reported messages, ban records) must be kept after an account is deleted under India's IT Rules. Update `apps/mobile/src/lib/legal.ts` with the final text. | Completion pass | Manoj |
| Supabase paid plan before launch: the free plan pauses the project after a week without activity (it happened once during the build). | Completion pass | Manoj |
| Google OAuth consent screen: publish it (out of "Testing") so any Google account can sign in, not only listed test users. | Module 2a | Manoj |
| Account deletion runs from the phone (lock, files, then the account). If the app closes half way, the next launch shows "Finish deleting". A server-side Edge Function with the service role would make it one step. | Completion pass | Later |
| Ban evasion with a different Google account isn't caught (only the same sign-in email is, D-023). Phone-number or device checks would be needed. | Completion pass | Later |
| Analytics (Module 8): no events are recorded yet. Pick a tool that works in India without extra consent screens, or use Supabase tables. | Module 8 | Later |
| The login screen's voice sample is a text-to-speech placeholder (`apps/mobile/assets/audio/login-sample.m4a`, voice "Rishi"). Record a real 15–20 second answer to "What do your friends remember you for?" (with the speaker's written consent) and replace the file. | Completion pass | Manoj |
