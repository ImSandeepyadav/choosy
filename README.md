# Choosy

Android-first friendship ("dosti") app for India where the girl chooses.

## Layout

```
choosy/
  apps/
    mobile/            Expo app (React Native + Expo Router, TypeScript); includes the team screen (D-018)
    admin/             unused: the team works inside the mobile app (D-018)
  supabase/            Supabase CLI project: migrations/ and tests/ (RLS checks)
  worker/              FastAPI media worker, /health only; not used by the app yet
  design/
    html/              Claude Design HTML export (source of truth for screens, copy and tokens)
    screens/           PNG exports (visual reference)
  docs/
    roadmap.md         build plan, modules 1–8 (D-011)
    decisions.md       owner decisions D-001…
    backlog.md         known gaps and who picks them up
    design-notes.md    log of design divergences
    legal/             Terms and Privacy drafts (need legal review)
  README.md
```

## Running each part

### Mobile app (`apps/mobile`)

```sh
cd apps/mobile
npm install
cp .env.example .env        # then fill in the two values
npx expo start              # press "a" for an Android emulator, or scan with Expo Go
# If port 8081 is taken by another project: npx expo start --tunnel --port 8082
```

Checks (all must pass):

```sh
npx tsc --noEmit
npx expo lint
npx expo export --platform android --output-dir /tmp/choosy-export
npx expo export --platform web --output-dir /tmp/choosy-web
```

The build plan is `docs/roadmap.md`.

### Media worker (`worker`)

Not used by the app: blurred photo copies are made on the phone (D-019) and media is served through signed URLs. It stays for future server-side media checks (see `docs/backlog.md`). See `worker/README.md`.

### Supabase (`supabase`)

Needs the Supabase CLI (`brew install supabase/tap/supabase`). The project is initialised and linked; migrations live in `supabase/migrations/`, RLS tests in `supabase/tests/`. See "Supabase CLI (Manoj)" below.

### Team screen (reviews, reports, waitlist)

There is no separate admin panel. Profiles with `is_admin = true` get "Review queue (team)" on My profile (D-018); see "Reviewing users (Manoj)" below.

## Manual steps for Manoj

1. Create a Supabase project in the **Mumbai (ap-south-1)** region.
2. Copy the **Project URL** and the **anon / publishable key** into `apps/mobile/.env`, using `apps/mobile/.env.example` as the template. Restart `npx expo start` after editing `.env`.
3. Supabase CLI: done in Module 2a (installed, `supabase init`, linked). See "Supabase CLI (Manoj)" below.
4. **Never put the service role key in `apps/mobile`.** Anything in `EXPO_PUBLIC_*` ships inside the app bundle. The service role key belongs only in `worker/.env` and in Edge Function secrets.
5. Confirm the Android package name `com.dreamyhook.choosy` in `apps/mobile/app.json` before the first Play Store upload. It can never be changed after that.
6. Add the design inputs if they're missing: `design/html/`, `design/screens/*.png`, `docs/design-brief.md`, `docs/spec.md`. Then re-check the tokens against the HTML and log any difference in `docs/design-notes.md`.

### Runtime check (setup isn't done until these pass)

1. `cd apps/mobile && npx expo start`, then open on an Android emulator or Expo Go.
2. In development, the "Dev menu" link (bottom of Login) shows 5 buttons: Girl app, Boy app, Login flow, Components, Supabase check.
3. Components: headings are Bricolage Grotesque and text is Figtree, not the system font. Compare the buttons, chips, badges, tags, avatars, level bar, bottom sheet and coin chip with `design/screens/`.
4. "Girl app" shows Discover / Chats / Profile and "Boy app" shows Requests / Chats / Profile, with the active tab in purple.
5. After steps 1–2 above: Supabase check → "Run check" shows "Supabase: OK".
6. With the worker running, `curl localhost:8787/health` returns `{"status":"ok"}`.

## Supabase CLI (Manoj)

The project is **choosy** in **South Asia (Mumbai), `ap-south-1`**, ref `ahbnkspmebdteemiuwde` (D-009). The CLI workflow is D-008:

- **Once per Mac:** run `supabase login`. The CLI keeps that login session; no access token goes in any file.
- **`.env.supabase`** at the repo root (git-ignored) holds only the database password:

  ```sh
  SUPABASE_DB_PASSWORD='...'
  ```

- **Before launching Claude Code** for any database work, load it in that Terminal window:

  ```sh
  set -a; source .env.supabase; set +a
  ```

- Claude Code must never open, read, print or modify `.env.supabase`.
- **Don't set `SUPABASE_ACCESS_TOKEN`.** A leftover token in the environment overrides the login session (an old one points at the wrong account or a deleted project). If it's set, remove it from `.env.supabase`, open a fresh terminal, source the file again and relaunch.
- A lost database password can be reset in Project Settings → Database.
- Create migrations only with `supabase migration new <name>`; never hand-write a timestamp.
- Useful commands from the repo root: `supabase db push` (apply new migrations), `supabase gen types typescript --linked > apps/mobile/src/lib/database.types.ts` (refresh app types).

## Google login setup (Manoj)

1. **Google Cloud Console:**
   - Create a project "Choosy".
   - Set up the OAuth consent screen: External, app name Choosy, publishing status **Testing**.
   - Add every Gmail account that will test as a **test user**.
2. **Credentials:** Create OAuth client ID → **Web application**. Authorized redirect URI: `https://ahbnkspmebdteemiuwde.supabase.co/auth/v1/callback`.
3. **Supabase → Authentication → Providers → Google:** enable it and paste the Client ID and Client Secret. The secret lives only there, never in the app.
4. **Supabase → Authentication → URL Configuration → Redirect URLs:** add `choosy://**` and `exp://**`.
5. **RLS tests:** run each file in `supabase/tests/` in the Supabase SQL editor (or `supabase db query --linked -f <file>`): `profiles_rls.sql`, `onboarding_rls.sql`, `social_rls.sql`, `completion_rls.sql` and `account_safety_rls.sql`. Each must print its `ALL … CHECKS PASSED` line. Everything in them is rolled back. `completion_rls.sql` and `account_safety_rls.sql` put their fake users in Noida and refuse to run once a real user lives there; move their fake users to an empty city first.

Changing a role (support only): roles are locked after the first choice (D-003). In the SQL editor, run the update in a transaction that first does `set local request.jwt.claims = '{"role":"service_role"}';`, otherwise it raises `ROLE_LOCKED`.

## Reviewing users (Manoj)

Reviews happen in the app (D-018). Make your own account a team member once, in the Supabase SQL editor:

```sql
update public.profiles set is_admin = true
 where id = (select id from auth.users where email = 'you@gmail.com');
```

Then **My profile → Review queue (team)** shows three tabs:
- **Review:** selfie, video selfie, photos, voice and video intro of everyone waiting; Approve or Reject. Approving grants the 30 welcome coins and lets boys in from the waitlist when their city has room (3 boys per verified girl, D-021).
- **Reports:** reason, details and the last messages; Ban or Dismiss.
- **Waitlist:** verified girls, admitted and waiting boys per city, and "Admit next".

The SQL helper still works from the SQL editor:

```sql
select public.admin_review_user('someone@gmail.com');                    -- approve (and admit a boy)
select public.admin_review_user('someone@gmail.com', false, false, 'Face not visible');  -- reject
```

**Coins and plans are in test mode** (D-017): buying coins, Premium or Plus in the app adds them without any payment. Turn it off before launch: `update public.app_config set test_payments = false;`.

**Supabase free plan:** a project with no activity for about a week is paused. If the app shows "Couldn't sign you in" or the CLI times out, open the dashboard and press **Restore project**.
