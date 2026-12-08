# PolicyDesk — security and data-protection checklist

The app stores agents' clients' personal and financial details (names, phone numbers, dates of birth, PAN,
addresses, premiums, KYC images). Under India's DPDP Act 2023 each agent decides how their clients' data is
used; PolicyDesk stores and processes it for them. This list is what the build does and what you must do.
It is not legal advice — have a lawyer review the privacy policy and terms before launch.

## Built in (checked by `npm test` where marked ✓)

| Rule | How |
| --- | --- |
| ✓ An agent can read and write only their own records | Row-level security on every agent table: `agent_id = auth.uid()` |
| ✓ Files are private per agent | Storage policies on bucket `docs`: first folder must be the agent's id; files open only through 10-minute signed links |
| ✓ A file record can point only to the agent's own customer or policy, inside their own folder | `documents` insert rule and `documents_own_folder` check |
| ✓ Upload limits | 8 MB, PDF / JPEG / PNG / WebP / HEIC only (bucket settings); per-plan file count (`docs_limit`) |
| ✓ Expired or suspended accounts cannot add data | `agent_active()` in insert/update rules (they can still read, export and delete) |
| ✓ Agents cannot change their own plan, expiry or status | `agents_guard` trigger |
| ✓ Admins do not see clients' records | No admin clause on agent tables; admins see counts and sums only |
| ✓ Support access is opt-in, read-only and logged | `admin_support_view()` checks the agent's switch and writes `audit_log` |
| ✓ Admin actions are logged | `audit_log`: plan/status changes, support views, edits to plans, announcements, posters |
| ✓ Payments cannot be faked from the app | Only edge functions write `payments`; `activate_payment()` is not callable by users; Razorpay signatures checked with HMAC and constant-time compare |
| Secret keys never ship in the app | Anthropic, Razorpay and WhatsApp keys are edge-function secrets. The app and admin panel hold only the public anon key, which is safe because RLS guards the data |
| AI scan files are not kept | `scan-policy` deletes the uploaded file after reading it |
| Account deletion | Settings › Delete my account removes all files and records (`delete-account`) |
| Data export | Settings › Export (JSON and CSV), also for expired accounts |
| `.env` files are not committed | `.gitignore` |
| Setup keys are not stored | `scripts/setup.mjs` asks for the Supabase token, Anthropic and Brevo keys with hidden typing and sends them only to Supabase; it writes only the public URL and anon key to files |
| Due alerts do not show client details on a locked Android phone | Notification channel with private lock-screen visibility |
| The app asks only for the permissions it uses | Camera, photos, notifications (after the agent turns alerts on); microphone removed from the photo picker |

## Your setup steps

- [ ] Create the Supabase project in **Mumbai (ap-south-1)**.
- [ ] Use a strong database password and keep it in a password manager; never put it in the app or admin files.
- [ ] Never put the **service-role key** anywhere except edge-function secrets.
- [ ] Turn on **Confirm email** and keep the OTP length at 6 (Authentication settings).
- [ ] Add only your own admin sites and `policydesk://` to Authentication → URL Configuration (and `exp://**` only while testing in Expo Go).
- [ ] Keep the code repository **private** (only the `policydesk-web` repo with the two web pages is public). Turn on two-factor sign-in for GitHub, Supabase, Cloudflare, Expo, Razorpay, Google Play and Apple.
- [ ] Add the backup secrets and run the backup workflow once; store `BACKUP_PASSPHRASE` safely.
- [ ] Give admin rights (`admins` table) only to people who need them, and remove them when they leave.
- [ ] Ask agents to turn support access off after you have helped them; review Admin › Audit log weekly.
- [ ] Fill the [brackets] in `privacy.html` and `legal.html`; have a lawyer review them.
- [ ] WhatsApp: agents must have their customers' consent before automatic reminders (shown in Reminder settings).

## Known dependency issue

- `xlsx` 0.18.5 (Excel import) has two high-severity advisories for reading crafted files
  (GHSA-4r6h-8v6p-xvw6 prototype pollution, GHSA-5pgg-2g8v-p4x9 ReDoS). npm will not get a fix: SheetJS now
  publishes fixed versions only from its own site. Fix:
  `npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` in `apps/mobile`. Until then the risk is limited to
  an agent importing a booby-trapped file into their own app.
- `npm audit` also lists `minimatch` inside Expo's build tools; it is not part of the app on the phone.

## If something goes wrong (breach response)

1. Rotate keys: Supabase → Project Settings → API (new anon/service keys and JWT secret), then
   `npx supabase secrets set` for Anthropic, Razorpay and WhatsApp keys, and update `apps/*/config.js` and the app `.env`.
2. Suspend affected accounts in the admin panel; check Audit log and Supabase logs for what was accessed.
3. Under the DPDP Act, inform the Data Protection Board and the affected agents (who inform their clients) without delay.
   Write down what happened, when, which data, and what you changed.
