# PolicyDesk — agent app, backend and admin panel

| Folder | What it is | Runs on (free) |
| --- | --- | --- |
| `apps/mobile` | The agent app for Android and iOS (React Native + Expo) | Phones; APK built on your PC (`scripts/build-apk.ps1`) or with Expo EAS |
| `apps/admin` | Admin web panel for your agency (agents, payments, plans, posters, announcements) + draft privacy and account-deletion pages | GitHub Pages (`/admin/`) |
| `apps/billing` | Public plans & billing website where agents pay by UPI, GPay, PhonePe, card or netbanking (Razorpay) + draft terms/refund page | GitHub Pages (`/pay/`) |
| `supabase/migrations` | Database tables and access rules | Supabase (Mumbai) |
| `supabase/functions` | Server code: AI scan, WhatsApp reminders, account deletion, Razorpay orders/verification/webhook | Supabase Edge Functions |
| `supabase/setup/cron.sql` | Nightly stats + daily reminder schedule, and how to make yourself admin | Supabase |
| `tests`, `supabase/tests` | Automated tests: business rules, app/server agreement, database access rules | Your PC (`npm test`) |
| `.github/workflows` | Nightly encrypted database backup | GitHub Actions (free) |
| `scripts/setup.mjs` | One-command setup of the Supabase project and all config files; also `admin`, `review`, `pages` (GitHub Pages) and `sites` (Cloudflare) | Your PC (Node) |
| `scripts/build-apk.ps1` | Builds and signs the Android APK with free tools (Java 17, Android SDK) | Your PC (Windows) |
| `docs` | [Fast launch plan](docs/fast-launch.md), [handover guide](docs/handover.md), [feature checklist](docs/feature-matrix.md), [security checklist](docs/security-checklist.md), [store listing draft](docs/store-listing.md) | — |

Plans are already set up: 14-day free trial, then **₹199 / month, ₹1,100 / 6 months, ₹2,200 / year**.

**How payment works (store-safe):** agents pay on the billing website, never inside the app. Razorpay shows UPI, Google Pay, PhonePe, Paytm, cards and netbanking. When the payment succeeds, the plan is extended automatically (the webhook is a backup if the agent closes the tab). The phone app only shows plan status: no prices, no buy buttons, no links to the website. **Keep it that way** — adding any of those inside the app breaks App Store rule 3.1.1 / 3.1.3 and Google Play's payments policy. You tell agents about the website yourself (WhatsApp, email, your sales team). You can still activate a plan by hand in the admin panel (Agents › click an agent › Apply), e.g. for cash or bank-transfer payments.

---

## ⚡ Quick start — one command, payments later

**Fastest path:** follow [docs/fast-launch.md](docs/fast-launch.md). In short:

1. Create a Supabase project (region **Mumbai**), a personal access token (supabase.com/dashboard/account/tokens), an Anthropic API key and a free Brevo account for login emails.
2. In this folder run `node scripts/setup.mjs`. It asks for those, then sets up the database (free mode: no payments needed), the server functions, the schedules and the login emails, and fills in every config file. Safe to run again.
3. **App on your phone:** in `apps/mobile`, run `npm install`, then `npx expo start` and scan the QR code with Expo Go.
4. **Installable Android app (APK)** to send to agents: from this folder run `powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1` (free, on your PC; section 6). The APK appears in `builds\`.
5. Make yourself admin after your first sign-in: `node scripts/setup.mjs admin you@example.com`. Admin panel and payment page online: `node scripts/setup.mjs pages https://github.com/<you>/policydesk-web` (section 5).

Sections 2–5 below are the same steps by hand, for reference or if the script stops. When you're ready for payments: run `supabase/setup/free-mode-off.sql`, then follow the Razorpay steps.

---

## 1. Install on your Windows PC (once)

1. **Node.js LTS** from nodejs.org, and **Git** from git-scm.com.
2. On your phone, install **Expo Go** from the Play Store / App Store.
3. Open **Command Prompt** in this folder (in File Explorer, type `cmd` in the address bar and press Enter).

## 2. Create the backend on Supabase (free)

1. Sign up at supabase.com → **New project** → name `policydesk`, region **Mumbai (ap-south-1)**, set a strong database password and keep it safe.
2. **SQL Editor** → New query → paste all of `supabase/migrations/20261203000000_init.sql` → **Run**. You should see "Success". Do the same, one at a time and in this order, with `20261203010000_payments.sql` and `20261205000000_documents_support.sql` (client files, logged support access, audit of admin changes).
   *Already set up with the first two files?* Run only `20261205000000_documents_support.sql`. If you use free mode, run `supabase/setup/free-mode.sql` again afterwards so trial accounts get the full file limit.
3. **Authentication → Sign In / Providers → Email**: keep Email on, turn **Confirm email** on, set **Email OTP length = 6**.
4. **Login emails (required):** Supabase's built-in email sender only reaches your own team, so connect a free sender:
   - Create a free account at brevo.com, verify a sender address, get the SMTP login.
   - Quickest: `node scripts/setup.mjs email` asks for Brevo's details and does the next three points for you.
   - Supabase → **Authentication → Emails → SMTP Settings** → enable custom SMTP and paste Brevo's details.
   - **Authentication → Emails → Templates**: put the code in **both Confirm signup and Magic Link** (a new agent gets "Confirm signup", a returning one "Magic Link"), for example: `Your PolicyDesk login code is {{ .Token }}`. Without it in Confirm signup, new agents get a link instead of a code.
   - **Authentication → Rate Limits**: raise "emails per hour" to what you expect (e.g. 100).
5. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key**. You need them in steps 4 and 5.

## 3. Deploy the server functions

In Command Prompt, from this folder:

```
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...   (from console.anthropic.com — AI scans are billed per use)
npx supabase functions deploy scan-policy
npx supabase functions deploy delete-account
npx supabase functions deploy send-reminders --no-verify-jwt
```

**Payments (Razorpay):**
1. Make sure `supabase/migrations/20261203010000_payments.sql` has been run (section 2).
2. Sign up at razorpay.com and complete KYC (PAN, bank account, business details). Razorpay checks your website, so put the billing site online first (step 5) and fill in `legal.html` and `privacy.html`.
3. Razorpay Dashboard → **Account & Settings → API Keys** → generate keys. Start with **Test mode** keys.
4. ```
   npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_... RAZORPAY_KEY_SECRET=...
   npx supabase functions deploy create-order
   npx supabase functions deploy verify-payment
   npx supabase functions deploy razorpay-webhook --no-verify-jwt
   ```
5. Razorpay Dashboard → **Webhooks → Add new webhook**: URL `https://YOUR-PROJECT-REF.supabase.co/functions/v1/razorpay-webhook`, pick a secret, tick events **payment.captured** and **order.paid**. Then `npx supabase secrets set RAZORPAY_WEBHOOK_SECRET=that-secret`.
6. Test with Razorpay's test UPI ID `success@razorpay` or a test card. When everything works, repeat steps 3–5 with **Live mode** keys.

Then open `supabase/setup/cron.sql`, follow its three steps in the SQL Editor, and run the last line with **your** email to make yourself a platform admin (sign in to the app once first so your account exists).

**WhatsApp reminders (later, optional):** create a WhatsApp Business account in Meta Business Manager, add a phone number, and get a template named `policy_reminder` approved with 5 variables, for example:
`Dear {{1}}, your {{2}} is due on {{3}}. Amount: {{4}}. Please pay on time to stay covered. — {{5}}`
Then: `npx supabase secrets set WA_TOKEN=... WA_PHONE_ID=...`. Until then the daily job simply skips, and agents use the free "Remind" button that opens their own WhatsApp.

## 4. Run the agent app on your phone

```
cd apps\mobile
copy .env.example .env
notepad .env          (paste your Project URL and anon key, save)
npm install
npx tsc --noEmit
npx expo start
```

The app uses **Expo SDK 58**; `npm install` installs everything it needs (the versions are pinned in `package.json`). Use the current Expo Go from the store. Scan the QR code with Expo Go (Android) or the Camera app (iPhone). Sign in with your email, enter the code, and you're in. Optional extra settings are listed in `.env.example` (support WhatsApp / email, privacy page, Google login).

If `npx tsc --noEmit` shows errors, copy them to Claude and they'll be fixed.

**Continue with Google (Android, optional):**
1. Google Cloud Console → APIs & Services → **OAuth consent screen** (External, app name, support email), then **Credentials → Create credentials → OAuth client ID → Web application**. Authorised redirect URI: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
2. Supabase → **Authentication → Sign In / Providers → Google**: turn on, paste the client ID and secret.
3. Supabase → **Authentication → URL Configuration → Redirect URLs**: add `policydesk://**` (and `exp://**` while testing in Expo Go).
4. In `apps/mobile/.env` set `EXPO_PUBLIC_GOOGLE_LOGIN=on` and restart Expo. The button shows on Android only: on iPhone, Google sign-in would also require Sign in with Apple, so iPhone users keep the email code.

## 5. Put the admin panel and payment page online (GitHub Pages, free)

The code lives in a **private** GitHub repo (section 8). The two web pages go in a second, **public** repo that holds
only them: free GitHub accounts serve Pages only from public repos. They contain no secrets (the Supabase address
and anon key in `config.js` are public by design).

1. Run `node scripts/setup.mjs` first: it fills `apps/admin/config.js` and `apps/billing/config.js`.
2. On github.com create a new **public**, empty repository named `policydesk-web` (no README).
3. From this folder run `node scripts/setup.mjs pages https://github.com/<you>/policydesk-web`. The first time, Git
   opens a GitHub sign-in window. Run it again after every change to the pages.
4. First time only: in that repo open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`,
   and Save. A minute later the pages are live:
   - admin panel `https://<you>.github.io/policydesk-web/admin/` (sign in with your admin email)
   - payment page `.../pay/`, privacy policy `.../pay/privacy.html`, terms and refunds `.../pay/legal.html`
   - account deletion `.../admin/delete.html` (Google Play asks for this link)
5. Fill the [brackets] in `apps/admin/privacy.html`, `apps/admin/delete.html`, `apps/billing/legal.html` and
   `apps/billing/privacy.html`, have a lawyer check them, and run step 3 again.
6. Razorpay prefers a real domain for KYC: add one (e.g. `pay.yourdomain.in`) under **Settings → Pages → Custom
   domain**. The pages then move to `https://pay.yourdomain.in/pay/` and so on; uploads keep the domain setting.

Both sites sign in with emailed codes, so no Supabase redirect address is needed. Prefer Cloudflare Pages? Run
`node scripts/setup.mjs sites` instead; it uploads the same two folders there.

## 6. Test builds and the stores

- **Android APK on your own PC (free, no account, no store):** from this folder run
  `powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1`. The first run installs Java 17 and the Android SDK
  into `C:\pdbuild` (about 5 GB, about an hour). Later runs take about 10 minutes, or up to an hour after a change to
  `app.json`, the icons or the libraries (the Android project is then made again). The signed APK appears in `builds\`
  and runs on Android 7.0 and newer. It uses the settings in `apps/mobile/.env`, so run `node scripts/setup.mjs`
  first; an APK named `...-NO-SERVER.apk` was built without them. **Back up `C:\pdbuild\keys`** privately (not in
  OneDrive): phones accept an update only if it is signed with the same key.
- Android test APK from Expo's cloud instead: `npx eas-cli login`, then in `apps/mobile`: `npx eas-cli build -p android --profile preview`.
- **Cloud builds do not see `apps/mobile/.env`** (it is never uploaded). `node scripts/setup.mjs` copies the app settings into `eas.json` (`build.preview.env` and `build.production.env`). If you set up by hand, copy `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` there yourself; otherwise the APK opens on a "no server address" message. These two values are public (they are inside every copy of the app).
- The app ID is `com.policydesk.app` (`apps/mobile/app.json`). Do not change it once agents have the app or it is in a store: a new ID is a different app. Replace `assets/icon.png` with the final logo.
- Store release: see the plan document (organisation accounts, Data safety form, account deletion is already in Settings).
- **Review demo account (both stores ask for one):** run `node scripts/setup.mjs review review@yourdomain.in`. It creates the login with the password you type, a yearly plan, and 5 sample customers and 8 policies with dues in the coming days (run it again the day before you submit, to refresh the dates). Give that email and password to Apple and Google in the review notes; reviewers use **Sign in with password** on the login screen.
- **Play's account-deletion page:** `apps/admin/delete.html` (fill its [brackets]); its address is `https://<you>.github.io/policydesk-web/admin/delete.html` (section 5).
- **What to write in the App Store review notes:** "PolicyDesk is a business tool sold by [your company] directly to insurance agents. Accounts and plans are purchased outside the app; the app contains no purchasing, prices or links to purchase. Free trial accounts can be created in the app." If Apple still asks for in-app purchase, the fallback is to add App Store subscriptions for iOS only (Apple keeps 15–30%).
- **Google Play:** Play Billing is required only for purchases made inside the app, and this app has none. Optional later: Google's *user choice billing* (India) would let you show Razorpay inside the Android app next to Google Play Billing, at a 4% lower Google fee.

## 7. Tests

```
npm install
npm test
```

Run from this folder (not `apps\mobile`). It checks the business rules (due dates, life status, totals, commission, Excel date reading), that the app and the reminder job agree on due dates, and — on a real in-memory Postgres with every migration — that agents can't see each other's data, expired accounts can't add records, admins see records only through the logged support view, file limits hold and payments can't be faked. Run it after every database change.

## 8. Backups and handover

- **The code on GitHub:** this folder is a git repository; keep its GitHub copy **private**. After a change: `git add -A`, `git commit -m "what changed"`, `git push`. `.gitignore` keeps out `.env` files, signing keys, backups and built APKs.
- **Nightly database backup:** runs in that private repository once you follow *Backups* in [docs/handover.md](docs/handover.md) (two secrets, one test run). Until then the nightly job fails and GitHub emails you about it.
- **For the developer who takes over:** start with [docs/handover.md](docs/handover.md); what is built and what still needs a live test is in [docs/feature-matrix.md](docs/feature-matrix.md).

## Free-tier limits to watch

Supabase Free: 500 MB database, 1 GB files, 50,000 monthly users, paused after a week of no activity, no backups of its own (the GitHub job above covers the database; files are not included). Expo EAS Free: 30 builds a month (not needed for builds on your PC). GitHub Pages: 1 GB site, 100 GB traffic a month. Plan to move Supabase to Pro once paying agents rely on it (it adds daily backups including files). File storage fills fastest: lower the per-plan file limit in Plans & prices if needed.
