# Choosy design notes

Log of every divergence between `design/html/` (source of truth) and the tokens in `apps/mobile/src/theme/`.

## Token differences

No differences found. `design/html/` was missing at setup time (Prompt 01), so the tokens from the setup prompt were used unchanged. Re-run the comparison once Manoj adds the HTML export.

## Assumptions to check once the design arrives

These weren't in the setup prompt, so I picked them. Each needs checking against `design/html/` and `design/screens/`.

- **Badge copy:** "Bharosemand", "Naya", "Super Dost" (the gallery passes these as labels; the `Badge` component takes `label` as a prop).
- **Requests tab icon:** `check` (the prompt names icons for the tab bar but not which one Requests uses). Dhundo = `search`, Chats = `chat`, Profile = `user`.
- **Avatar corner radius:** `round(size × 0.32)` ("radius scales with size"). Lock badge: white circle, about 36% of avatar size, bottom-right.
- **Chip label size:** 15/20. **CoinChip:** accentSoft pill with a 14px/700 number.
- **Button pressed states:** primary → `primaryPressed` bg; secondary and text → `primaryPressed` border/text; danger → 85% opacity (no token for pressed danger). Disabled → 40% opacity.
- **Tab bar:** 60 + bottom inset (min 16), so 76 on devices without a gesture inset. Labels 12/16, 700 active, 500 inactive.
- **Splash / adaptive icon background:** still the Expo template blue (`#208AEF` / `#E6F4FE`) in `app.json`. Not touched in this prompt.
- **"Module N me banega" numbers:** provisional, in `apps/mobile/src/navigation/modules.ts` (auth 2, profile 3, dhundo/requests 4, chats 5). Confirm against `docs/spec.md`.

## Module 2a (Prompt 02 v4)

Source: `design/html/Choosy Prototype (English).html` (bundled export, unpacked for reading). D-006: all copy is English.

### Hinglish → English conversion

| Where | Old | New |
|---|---|---|
| Girl tab label / icon | Dhundo / `search` | Discover / `compass` (design `Nav`, `en=true`) |
| Boy Requests tab icon | `check` | `inbox` (design `Nav`) |
| Girl feed placeholder title | Dhundo | Discover |
| Role placeholder title | Tum kaun ho? | Who are you? (now the real Role screen) |
| Placeholder body | Module N me banega | Coming in Module N |
| Dev menu | Ladki app / Ladka app | Girl app / Boy app |
| Supabase check | Check karo / Check ho raha hai… | Run check / Checking… |
| Supabase check | Project ref mila: … / URL me project ref nahi mila / (khaali) | Project ref: … / No project ref found in the URL / (empty) |
| Supabase check result | (raw error) | Supabase: OK / Supabase: error + details |
| BottomSheet backdrop a11y label | Band karo | Close |
| Gallery | Dosti ki shuruaat / Aaj ka sawaal / Aage badho N | The start of a friendship / Today's question / Continue N |
| Gallery badges | Bharosemand / Naya / Super Dost | Trusted / New / Super friend (design copy) |
| Gallery tags | Izzat se baat / Time pe reply | Respectful (design) / Replies on time (**guess**, not in design) |
| Gallery field | Tumhara naam / Naam likho | Your name / Type your name |
| Gallery sheet | Sheet kholo / Pakka? / Bahar tap karo… / Theek hai | Open sheet / Are you sure? / Tap outside or press the button to close the sheet. / OK |
| Chip key | khana | food |

Code-only identifiers kept to avoid churn: route file `dhundo.tsx`, Badge variant keys `bharosemand` / `naya` / `superDost`.

### Divergences and guesses

- **Design screen labels** in the English HTML are still partly Hinglish ("10 Dhundo feed", "17 Meri profile"). Those are artboard names, not app copy; the visible tab label is "Discover".
- **Tab bar styling:** the design shows a 20px icon inside a 60×30 purple-tint pill for the active tab. The app keeps the Prompt 01 tab bar (24px icon, tint colour only). Not changed in this module.
- **Placeholder module numbers** (`navigation/modules.ts`: profile 3, discover/requests 4, chats 5) are still provisional.

### Login (01 Login)

- Copy, colours, sizes and spacing follow the design exactly. The logo uses Bricolage Grotesque 800, so `BricolageGrotesque_800ExtraBold` was added to `theme/fonts.ts` (same package, no new dependency).
- **Voice sample card:** drawn as in the design (44px play circle, 30 bars, "0:18"), but it is **decorative and doesn't play**. This module has no audio asset.
- **Simulated status bar and home indicator** from the artboard are not drawn; the real system bars are used.
- **Top content scrolls** on short screens so the 52px headline never pushes the Google button off-screen. The design is a fixed 844px artboard.
- **Loading state:** the white Google button shows a purple spinner and is disabled. Not in the design.
- **Error text** ("Couldn't sign you in. Please try again.") sits under the button in marigold (`accent`) for contrast on purple. Not in the design.
- **Terms / Privacy sheets:** body copy from the prompt; the sheet has no title and an "OK" button (**guess**).
- **Dev menu link** (dev builds only) under the legal line, in `purpleTint`.

### Role (02 Role)

- Copy, card layout, portraits (re-drawn in SVG from the design's `Portrait` component), and the info box follow the design.
- **Back button removed.** In the design it goes to Login, but here the user is already signed in, so the guard would send them straight back. The "Sign out" text link at the bottom replaces it.
- **Pressed card state:** border turns primary purple (**guess**, not in the design).
- **Confirm sheet:** "Are you sure?" / "Only support can change this later." / "Yes, continue" / "Go back" (prompt copy). While saving, the primary button reads "Saving…" (**guess**).
- **Errors** ("This has already been chosen." / "Something went wrong. Please try again.") show in `danger` under the cards.

### Routing and placeholders

- **Splash-style loader:** purple background, marigold "Choosy" wordmark and a spinner (**guess**, matches Login).
- **Onboarding placeholder titles:** "Get set up" for both girl and boy, "Waitlist" for the boy waitlist (**guesses**; bodies are prompt copy).
- **Profile load failure** (signed in but the profile can't be fetched) shows "Something went wrong. Please try again." with "Try again" and "Sign out". This screen isn't in the prompt's guard table; it was added so the app never sits on a loader forever.
- **Dev menu** moved to `/dev`. Its previews skip the guard until the sign-in state changes.

## Module 2b (onboarding)

Frames 03–09, 04b, 08b, S7, S8 and S9. Copy is the design's except where noted.

- **City chips (D-012):** frames 04 and 06 have one "Area" field. The app keeps "Area" (locality) and adds a "City" chip row under it. Cards will show "Area, City".
- **Date of birth:** a numeric field that formats itself as DD/MM/YYYY (no date-picker dependency). Errors: "Enter your date of birth as DD/MM/YYYY.", "Choosy is for people 18 and over."
- **Verify (03, 05):** the design shows only the start state. Added states: the captured selfie fills the stage with a "Selfie ready" pill; "Start again"; "Sent for review" when coming back after submitting; camera permission is asked inside the dark stage. The girl's 10-second video selfie is recorded muted, with the caption "Slowly turn your head left, then right" and a timer pill.
- **Voice intro (07):** after recording, the record button is replaced by a voice player card with "Record again". "Get another question" cycles through 7 app questions (the design's question first). Recording stops itself at 0:20; under 3 seconds is refused.
- **Video intro (08):** while recording the marigold dot becomes a red stop square (enabled after 3 seconds). After recording, the clip loops in the stage; "Record again" replaces the checklist.
- **Girl profile video (04):** "Add" opens a bottom sheet with the same 15-second recorder. Once added the row says "Added · stays blurred" and the button becomes "Remove".
- **Photos:** tapping a photo asks "Remove photo?". The girl's own thumbnails are blurred with a lock badge, as in frame 04.
- **Waitlist (09):** statuses are real (Done / In review / Needs a retake), so a fresh submission shows "In review" for all three, not "Done". "View profile" and "Prototype: you're in" are replaced by "Sign out" (the profile tab isn't reachable while waitlisted). Pull down to refresh.
- **Notifications (04b, 08b):** no welcome-coins toast yet (Module 6).
- **S7:** the boy card preview is left out until the feed exists (Module 3); a short line says the feed arrives in Module 3.
- **S9:** the fake notification banner at the top is left out; the screen shows once, then "See requests" goes to Requests.
- **New icons** (from the design's `Ic` component): camera, video, shield, refresh, plus, clock, bell, pause; `stop` is new (filled square).
- **TextField** now matches frames 04/06: 52 tall, 16px Figtree medium, label in secondary text colour.

## Modules 3–8

- **Discover (10, 11):** the quick chips are All, Trip partner, Gym buddy, Just chatting. Purpose maps to the boy's tags (gym → Gym partner, trip → Trek planner); "Friends in a new city" and "Just chatting" show everyone. The Filters sheet has Purpose, **Area = city chips** (D-012), **Language** (Hindi, English, Punjabi; D-026) and "Only trusted boys" (Premium). "Trusted" = tags from at least 2 different girls; "Super friend" = 5; "New" = admitted in the last 14 days.
- **Boy cards** show up to 2 "What girls said" tags (green) and his "good friend for" tags (outline). Photos are the blurred 32 px copy with a lock badge (D-019); without one, the illustrated placeholder.
- **Answers to questions (not in the design):** when a boy answers by voice, the girl's Chats tab shows "Rohit answered your question" with the voice, a Friend request button and a dismiss ✕. The design only implies this via the 04b notification.
- **S2** is a full screen rather than a sheet; **S3** (not enough coins) is a sheet on Requests (Boost) and a redirect to Coins (unlock, extra request) with "You need N coins for this."
- **Purchases (15b, 16b, 33b):** the sheet is titled "Test purchase" and says no money is charged (D-017). It doesn't use Google Play's name or look.
- **Plus (33)** lists "One Boost every week", "Up to 3 voice intros on different questions" and "Weekly report"; the report shows real 7-day counts once Plus is on. The boy profile (12) shows each intro as its own purple card ("He answered this question", then "He also answered").
- **Requests (28):** a declined card disappears at once with a "Declined · Undo" toast; the decline is sent after 5 seconds unless undone (28b). "N girls viewed your profile today" appears only when N > 0.
- **Chat (19, 25b, 31):** the level row text changes per level ("3 more days, then voice notes", "Both tap Reveal to become Friends", "7 more active days to Close friend"…). Level 2 shows a Reveal bar; Level 4 shows "Make X your Best Friend?" once the days are reached. The ⋯ button opens Friendship ladder / Report / Block. Voice notes: tap the mic to record, tap stop, then send (up to 60 s).
- **Level up (25)** opens once per new level, also for Levels 2, 4 and 5 with their own copy; long level names shrink to fit.
- **Media viewer (23)** blocks screenshots and screen recording (`expo-screen-capture`), so device screenshots of it come out black.
- **Report (27, 34d):** "Also block" is on by default, as in the design. **S10/S11** share one screen.
- **My profile (17, 34):** Edit opens the profile form; boys get "Re-record voice/video intro", the paid-unlock switch, Boost and Plus; girls get Profile video, Notifications (opens system settings) and Premium. Team members also see "Review queue (team)".
- **Tab bar:** now the design's 60×30 purple-tint pill behind a 20 px icon (was a backlog item from Module 2a).
- **S13** covers the whole app while the phone is offline and disappears by itself when it's back.

## Completion pass (not in the design; built from its parts)

- **Unread:** each chat row shows a marigold count, and the Chats tab shows the total as a marigold badge. Both update in realtime and clear when the chat is opened (D-025).
- **Retakes:** when the team rejects a selfie or an intro, Discover / Requests / the waitlist show a card with the team's reason and a "Retake" button that opens the same recorder (`/re-record/verify|voice|video`).
- **Welcome toast:** "You got 30 welcome coins" shows once, the first time the app opens after approval.
- **Profile form:** a Languages chip group; during onboarding, an optional "Invite code" field.
- **Coins (15, 34b):** the "Earn free coins" card shows "Your code ABC123"; below it a "Have an invite code?" field with Apply, until the user is verified (D-024).
- **Delete account:** a screen listing what is deleted, "Delete my account" (danger) and "Keep my account", then a confirm sheet (D-022). Linked from My profile and the waitlist. The suspended screen also has "Delete my account" (red text button, same sheet). If deletion stopped half way, the app opens on "Your account is being deleted." with "Finish deleting" and "Sign out".
- **Legal:** Terms and Privacy open as in-app pages from Login and My profile (D-028).
- **Team queue:** a red line on a person who signed up again after a banned or reported account was deleted (D-023).
- **Icon and splash:** marigold "C" on #4B1F7A (D-029).

## Design audit (frame-by-frame check against the prototype)

Fixed to match the design: Report flag on the boy profile (12, D-030); My profile's Boost row opens the Boost sheet (34 → 30); "Send request · in N days" disabled button (S5); "Change filters" always on the empty feed (S1); toasts "10 coins spent · N left" (S2), "25 coins spent · N left" (22), "Restored" after Undo (28b), "Premium is on · 50 coins added" (16b); "Your new friendships" heading (S4); the "Boost · 24 hours · 40" row (S3); the S8 note shows while in review; "Enough for your first photo unlock" (15, until the first unlock); "Video selfie in review" (S7); the icebreaker stays for all of Level 1 (19); the login voice sample plays (01, placeholder audio, see backlog).

Kept different on purpose:
- **Level 3 level-up (25):** the design says photos "can open" and shows "Reveal photos". In the app, Reveal happens at Level 2 and is what makes Level 3 (D-019), so at Level 3 photos *are* open: "…are open for free…", "Photos stay private to the two of you." and "See photos".
- **Blocked message (19):** "…message had contact details." instead of "…had a phone number.", because handles and links are blocked too (D-020). The second sentence is the design's.
- **S5:** "No worries, let's chat first." and "Sure, no rush." are tappable quick replies, not sample bubbles.
- **Send a question (13 → 14):** after sending, a toast and back to the profile; frame 14 ("Sent") is about friend requests, so it isn't reused for questions.
- **Not in the design:** if the first load fails, Discover, Chats, Requests and Chat show the error with "Try again" instead of an endless skeleton; Chat shows skeleton bubbles while it loads.
- **Dev only:** `/dev/states` previews the retake card, the suspended screen and "Your account is being deleted" with sample data (not tappable), since real test accounts can't safely be put into those states.
