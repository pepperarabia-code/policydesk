# PolicyDesk — handover guide

For the developer who takes the project over. Setup for a first-time install is in the [README](../README.md);
this page explains how the pieces fit, how to work on them, and how to run the service day to day.

## What is in the repository

| Folder | What it is | Tech |
| --- | --- | --- |
| `apps/mobile` | Agent app for Android and iOS | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| `apps/admin` | Platform admin panel (one HTML file) | Static HTML + supabase-js from a CDN, hosted on GitHub Pages (`/admin/` of the public `policydesk-web` repo) |
| `apps/billing` | Plans page where agents pay (Razorpay) | Static HTML, GitHub Pages (`/pay/`) |
| `supabase/migrations` | Tables, access rules (RLS), database functions | Postgres SQL, run in order |
| `supabase/functions` | Server code that needs secret keys | Deno edge functions |
| `supabase/setup` | Schedules (pg_cron), admin bootstrap, free mode on/off | SQL to paste in the SQL Editor |
| `supabase/tests`, `tests` | Database access-rule tests, business-rule tests | `node --test`, PGlite |
| `.github/workflows/db-backup.yml` | Nightly encrypted database backup | GitHub Actions |
| `scripts/setup.mjs` | One-command setup of a Supabase project and all config files; `admin`, `review`, `pages` (GitHub Pages), `sites` (Cloudflare) commands | Node, Supabase Management API, Supabase CLI 3 |
| `docs/` | This guide, feature checklist, security checklist, store listing | Markdown |

There is no separate API server: the app and the admin panel talk to Supabase directly, and the database's
row-level security decides what each signed-in user may read and write. Only the edge functions hold secret
keys (Anthropic, Razorpay, WhatsApp).

## How the agent app works

- **Screens** live in `apps/mobile/app` (file-based routes). `_layout.tsx` is the gate: login → onboarding → tabs.
- **Data** goes through one store, `src/lib/store.tsx`. Screens call `st.save(kind, record)`, `st.saveMany(kind, records)`
  and `st.remove(kind, id)`; never call Supabase tables from a screen.
  - Records keep a few typed columns; every other field is kept in the row's `extra` JSON (`toRow` / `fromRow`).
    Add a field to a form and it is saved without a migration. Add it to `CORE` in the store only if the
    database needs it as a column (for rules, reports or reminders) and add that column in a new migration.
  - **Offline:** changes show at once and are written to the server. With no connection they go into an outbox
    on the phone (`pd_outbox_<user>` in AsyncStorage) and are sent when the app comes back to the front, every
    30 seconds while anything waits, or when the agent taps the banner on Home. The last good copy of all data is
    cached on the phone so the app opens offline. Files (upload, open, delete) and AI scans need a connection.
  - Bulk saves (Excel import) are sent in batches of 200.
- **Business rules** (due dates, life status, totals, commission, date parsing) are in `src/lib/domain.ts`, with
  no React imports, and are tested by `tests/domain.test.mjs`. `supabase/functions/_shared/dates.ts` repeats the due-date
  rules for the reminder job; `tests/parity.test.mjs` fails if the two disagree.
- **Files** (`src/lib/docs.ts`, `src/ui/docs.tsx`): policy copies and KYC files go to the private `docs` bucket under
  `<agent id>/docs/`, with one row per file in `documents`. They open through 10-minute signed links. The plan's
  `docs_limit` caps how many files an agent keeps; 8 MB per file, PDF or image.
- **AI scan** (`src/lib/scan.ts` → function `scan-policy`): uploads to `<agent id>/scans/`, the function reads it with
  Claude (`ANTHROPIC_MODEL`, default `claude-sonnet-5-5`), deletes the file and returns fields for the form to pre-fill.
  The agent always checks and saves the form themselves.
- **Login:** email one-time code for everyone; password sign-in for store-review accounts; "Continue with Google" on
  Android when `EXPO_PUBLIC_GOOGLE_LOGIN=on` (`src/lib/oauth.ts`, route `app/auth-callback.tsx`). Google is off on
  iPhone on purpose: offering it there would also require Sign in with Apple.
- **Due alerts** (`src/lib/alerts.ts`): local notifications the phone schedules itself, so no Firebase or push
  server. `alertPlan()` in `domain.ts` decides the text (tested); `useDueAlerts()` in the root layout reschedules
  the next 7 days whenever records change, clears them on sign-out, and opens Renewals when one is tapped.
  The agent turns them on from Home (asked once) or Reminder settings; the choice is kept on the phone
  (`pd_alerts`). The Android channel hides details on a locked screen.
- **Payments are never in the app.** It shows plan status only. Prices and the payment page live on the billing website.

## Database rules in one paragraph

Every agent-owned table has `agent_id` and four policies: read own rows always; insert and update only while the
plan is active (`agent_active()`); delete own rows. Agents cannot change their own plan, expiry or status
(`agents_guard` trigger). Admins are users listed in `admins`; they see account totals (`admin_agents()`), never
records directly. To help an agent, an admin uses **Open records (logged)** in the admin panel, which calls
`admin_support_view()`. It works only while the agent has turned on *Allow support access*, it is read-only, and
every call is written to `audit_log` together with plan changes, suspensions and edits to plans, announcements and
poster templates. Payments are written only by edge functions (`activate_payment()`).

## Working on it

```powershell
cd apps\mobile
npm install
npx expo start          # scan the QR code with Expo Go
npx tsc --noEmit        # type check — must stay clean
```

```powershell
npm install             # in the policydesk folder: test tools (PGlite)
npm test                # business rules, app/server parity, database access rules
```

- **Database changes:** add a new file in `supabase/migrations` named `YYYYMMDDHHMMSS_what.sql`. Never edit a
  migration that has already been run on the live project. Run `npm test`: it applies every migration to a
  fresh in-memory Postgres and checks the access rules. Then run `node scripts/setup.mjs`: it runs only the files
  the live database has not had, each in one transaction, and records them in the same table the Supabase CLI
  uses (so `npx supabase db push` works too).
- **Edge functions:** `npx supabase functions deploy <name>`. Secrets: `npx supabase secrets set NAME=value`.
- **App releases:** `npx eas-cli build -p android --profile production`, then `npx eas-cli submit -p android`
  (same with `-p ios`). Bump `version` in `app.json` for every store release.
- **Admin panel / billing site:** edit the HTML in `apps/admin` or `apps/billing`, then `node scripts/setup.mjs pages https://github.com/<you>/policydesk-web`.

## Running the service

| When | What | Where |
| --- | --- | --- |
| Every night 02:00 IST | `refresh_agent_stats()` fills the admin totals | pg_cron (`supabase/setup/cron.sql`) |
| Every night 02:00 IST | Encrypted database backup | GitHub Actions (`db-backup.yml`) |
| Every morning 09:00 IST | WhatsApp reminders for dues 7 and 1 days ahead (agent's own setting) | pg_cron → `send-reminders` |
| On payment | Plan extended automatically | `verify-payment` + `razorpay-webhook` |
| Weekly | Look at Audit log and Payments in the admin panel; check the backup job is green | Admin panel, GitHub |

### Backups

Supabase Free has no backups, so `.github/workflows/db-backup.yml` makes one every night.

**Set up (once):**
1. Push the project to a **private** GitHub repository.
2. Supabase → **Connect** → *Session pooler* → copy the connection string and put your database password in it.
   (Use the session pooler: GitHub's runners cannot reach the direct connection, which is IPv6-only.)
3. GitHub → repository → **Settings → Secrets and variables → Actions** → add
   `SUPABASE_DB_URL` (that string) and `BACKUP_PASSPHRASE` (a long random phrase; keep it in your password manager —
   without it the backups cannot be opened).
4. **Actions → Nightly database backup → Run workflow** once and check it turns green.

Each run keeps a file `policydesk-db-YYYY-MM-DD.tar.gz.gpg` for 30 days (Actions → the run → Artifacts).
It covers the database, including logins; files in Storage are not included (Supabase Pro adds Storage
backups, or copy the bucket with `npx supabase storage cp -r ss:///docs ./docs-copy --experimental`).

**Restore** (into a new, empty Supabase project, or to look at old data on your computer):
```powershell
gpg --output backup.tar.gz --decrypt policydesk-db-2026-12-05.tar.gz.gpg
tar -xzf backup.tar.gz
psql "NEW_DB_URL" -f backup/roles.sql
psql "NEW_DB_URL" -f backup/schema.sql
psql "NEW_DB_URL" -c "SET session_replication_role = replica" -f backup/data.sql
```
Test a restore once before launch, so you know it works when you need it.

### Common admin tasks

- **Make someone an admin:** they sign in to the app once; then run the last line of `supabase/setup/cron.sql` with their email.
- **Activate a plan by hand** (cash, bank transfer): admin panel → Agents → click the agent → choose plan → Apply.
- **Change prices, scan / WhatsApp / file limits:** admin panel → Plans & prices. Changes apply at once and are logged.
- **Agent asks for help with their data:** ask them to turn on *Settings → Allow support access*, then use
  **Open records (logged)** on their row. Ask them to turn it off afterwards.
- **Agent wants their account deleted:** they use *Settings → Delete my account* (removes their files and all records).

## Known limits and next steps

- Not verified on a real phone or a live Supabase project in this round: typecheck, a full Android bundle and the
  automated tests pass, but run through the test list in `feature-matrix.md` on a device before release.
- Hindi/regional languages and vehicle-number lookup are not built (see `feature-matrix.md`). Due alerts are on-phone
  notifications; there is no server push.
- Excel import runs in the app (batches of 200, duplicates skipped) rather than as a server function; this keeps the
  same access rules and works for books of a few thousand rows.
- Sub-agents are records for commission splits; they do not have their own logins yet.
