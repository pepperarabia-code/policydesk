# PolicyDesk: the fastest way to launch

The code is done. What still takes time is setting up the live services and waiting for other companies
(Google, Apple, the D-U-N-S business number, Razorpay). This plan does the setup in one sitting, puts the app
on agents' phones within two days without any store, and runs all the waiting in parallel.

## Day 1: everything working on your own phone (about 2 hours)

1. **Accounts you need today** (all free):
   - Supabase: create a project, region **Mumbai (ap-south-1)**. Then create a personal access token at
     supabase.com/dashboard/account/tokens.
   - Anthropic (console.anthropic.com): an API key for AI policy scans. Scans are billed per use; add a small credit.
   - Brevo (brevo.com): verify a sender address and get the SMTP login, so agents receive their login codes.
2. **One command sets up the whole backend.** In the `policydesk` folder:
   ```powershell
   node scripts/setup.mjs
   ```
   It asks for the token and keys, then creates the database, turns on free mode (no payments needed),
   deploys the 6 server functions, sets the schedules, sets up 6-digit login codes in both login emails,
   connects Brevo, and fills in `apps/mobile/.env`, `eas.json` and both website config files.
   It is safe to run again: it skips what is done and lists anything left at the end.
3. **The app on your phone:**
   ```powershell
   cd apps\mobile
   npm install
   npx expo start
   ```
   Scan the QR code with Expo Go. Sign up with your email, then run
   `node scripts/setup.mjs admin you@example.com` to make yourself admin.

## Also on day 1: start the long waits

| Start now | Why | Typical wait |
| --- | --- | --- |
| **D-U-N-S number** (free, dnb.com; first check whether your company already has one) | Needed for company developer accounts at Google and Apple | Days, up to about 30 |
| **Google Play Console**, company account (one-time US$25) | Store release for Android | Identity check: a few days |
| **Apple Developer**, company account (US$99 a year) | iPhone release | After D-U-N-S, a few days |
| Razorpay KYC (only if you charge from day one) | Payments on the billing site | 1–2 weeks |
| Meta WhatsApp Business (only for automatic reminders) | The Remind button already works without it | A few days |

None of these blocks the next step.

## Day 2: real agents using it (no store needed)

Build the APK on this PC with free tools (no account needed). From the `policydesk` folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
```

The first run sets up Java 17 and the Android SDK (about an hour); later runs take about 10 minutes, or up to an
hour after a change to `app.json`, the icons or the libraries. The APK appears in `policydesk\builds\`. Alternatively, Expo's cloud builds it without installing anything:
`cd apps\mobile`, `npx eas-cli login`, `npx eas-cli build -p android --profile preview` (about 15 minutes).

Send the APK to 3–5 friendly agents on WhatsApp.
Android asks once to allow "install unknown apps"; then it works like any app. This is a real launch for a
small group: their data is live, backed up nightly, and private to each agent.

For an App Store or Play Store reviewer, run `node scripts/setup.mjs review review@yourdomain.in`. It creates the
review login with a yearly plan and sample records.

## Days 2–6: test and fix

Work through *Before release — test on a real phone* in [feature-matrix.md](feature-matrix.md) with the first
agents. Send any problem (a screenshot plus what you tapped) to Claude for a same-day fix, then build a new APK.

## Week 2 and later: the stores

- **Google Play:** as soon as the console account is verified, build with
  `npx eas-cli build -p android --profile production`, upload with `npx eas-cli submit -p android`, and use the
  **internal testing** track first. It reaches up to 100 testers you name, usually within hours. Then promote
  it to production; reviews usually take a few days.
  - With a *personal* account instead of a company account, Google first requires a 14-day closed test with at
    least 12 testers. A company account (D-U-N-S) avoids that.
- **App Store:** once the Apple account is active, build and submit with `-p ios`. Allow 1–2 weeks including
  one possible rejection. Review notes are in [store-listing.md](store-listing.md).

## What you can switch on later, without a new app version

| Later | How |
| --- | --- |
| Charging for plans | Razorpay keys (README section 3), then run `supabase/setup/free-mode-off.sql` |
| Automatic WhatsApp reminders | Meta account and approved template, then `npx supabase secrets set WA_TOKEN=... WA_PHONE_ID=...` |
| Admin panel and billing site online | `node scripts/setup.mjs pages https://github.com/<you>/policydesk-web` (GitHub Pages, README section 5) |
| Google sign-in on Android | README section 4 (needs a new APK build, since it is an app setting) |

## Realistic timeline

| Milestone | When |
| --- | --- |
| Working on your phone against the live server | Day 1 |
| First agents using it (APK) | Day 2 |
| Tested with real agents' data | End of week 1 |
| On Google Play | Week 2–3, depending on account checks |
| On the App Store | Week 3–5, depending on the D-U-N-S number |

The waits for Google, Apple and D-U-N-S cannot be shortened from our side. Starting them on day 1 is what saves
the weeks.
