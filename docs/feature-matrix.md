# PolicyDesk — feature checklist

Requirements from *PolicyDesk – Build Requirements* (1 Dec 2026) and *Backend, Free Hosting & App Store Plan*
(3 Dec 2026), checked against the code on 5 Dec 2026.

**Status:** ✅ built · 🟡 built, needs a live check (device, Supabase project or third-party account) · ⬜ not built

"Checked by" says what has verified it so far: **tsc** = type check, **bundle** = full Android bundle builds,
**unit** = `tests/*.test.mjs`, **db** = `supabase/tests/rls.test.mjs` (real Postgres, all migrations).

## The five new features

| Feature | Where | Status | Checked by |
| --- | --- | --- | --- |
| AI auto-fill from a policy PDF or photo | `src/lib/scan.ts`, function `scan-policy`, Home › Policy with AI | 🟡 needs `ANTHROPIC_API_KEY` and sample policies (requirement item 8) | tsc, bundle |
| Motor quick entry: vehicle number + RC scan | Policy form (motor) › Scan RC | 🟡 same as above | tsc, bundle |
| Bulk import from Excel or CSV | `app/import.tsx` — column matching, duplicate skip, batches of 200 | 🟡 try with the client's real export (item 9) | tsc, bundle, unit (date/mode parsing) |
| WhatsApp renewal reminders (Business API) | function `send-reminders`, Settings › Reminder settings (with message preview) | 🟡 needs Meta account and approved template | unit (parity with app), tsc |
| Tiered plans and payment | Plans in database, billing website + Razorpay, admin Plans & prices | 🟡 Razorpay test mode run | db (`activate_payment`, guard) |

## Agent app

| Area | Screens | Status |
| --- | --- | --- |
| Sign-in | Email code, password (store review), Google on Android (flag) | ✅ email/password · 🟡 Google needs provider setup |
| Onboarding | Name, mobile, agency name | ✅ |
| Home dashboard | Totals, due in 30 days, expired, plan banner, offline/sync banner, announcements | ✅ |
| Customers | List, detail, form (individual / corporate), KYC checklist | ✅ |
| Policies | 5 lines (life, health, motor, WC, SME) form, detail, schedule, mark paid, renew | ✅ |
| Documents | Policy copies and KYC files per customer / policy, open, delete, plan file limit | ✅ (🟡 device upload test) |
| Renewals & dues | Upcoming renewals and premiums, WhatsApp remind, mark paid | ✅ |
| Life report | Live, matured, holiday, paid-up, lapsed | ✅ (rules in `lifeStatus`, unit-tested) |
| Claims, endorsements | Lists and forms, linked to policies | ✅ |
| Financial management | Commission report, payment outstanding, sub-agent accounting | ✅ (commission split unit-tested) |
| Tools | Birthdays & anniversaries, vehicle documents, motor calculator | ✅ |
| Leads | Queue, list, pool, lead detail with notes, convert to customer | ✅ |
| Search | Customers and policies (name, mobile, policy number, vehicle) | ✅ |
| Posts / posters | Built-in and admin templates, agent photo and contact, share as image | ✅ |
| Settings | Profile, branding, bank details, insurers, reminder settings, sub-agents, plan status, export (JSON / CSV), support access switch, delete account | ✅ |
| Offline use | Cached copy, outbox, auto-sync, retry banner | ✅ (🟡 airplane-mode test on device) |
| Due alerts on the phone | 9 am local notification on days a premium or renewal is due (names up to 3 customers), tap opens Renewals; Home asks once, switch in Reminder settings; details hidden on the lock screen; no Firebase needed (`src/lib/alerts.ts`, rule `alertPlan`) | ✅ (rule unit-tested · 🟡 device test) |

## Backend and admin

| Requirement | Where | Status | Checked by |
| --- | --- | --- | --- |
| Each agent sees only their own data | RLS on every agent table and on Storage | ✅ | db |
| Expired accounts keep read / export, cannot add | `agent_active()` in insert/update rules | ✅ | db |
| Agents cannot change their plan | `agents_guard` trigger | ✅ | db |
| Admin sees accounts, plans, usage, performance totals | `admin_agents()`, nightly `refresh_agent_stats()`, admin Overview / Agents | ✅ | db (access) |
| Support access: only with agent's permission, read only, every view logged | `admin_support_view()`, admin › Open records (logged) | ✅ | db |
| Audit log of admin actions | `audit_log`: plan/status changes, support views, plans / announcements / posters edits; admin › Audit log | ✅ | db |
| Plans, limits (scans, WhatsApp, files) | `plans`, admin › Plans & prices | ✅ | db |
| Poster templates, announcements | admin panel | ✅ | db (only admins write) |
| Payment on the website, not in the app | `apps/billing`, `create-order`, `verify-payment`, `razorpay-webhook` | 🟡 Razorpay test mode | db (`activate_payment` idempotent) |
| Account deletion | Settings › Delete my account → `delete-account` (files + records) | 🟡 run once on the live project | — |
| Nightly backup (free plan has none) | `.github/workflows/db-backup.yml` | 🟡 add secrets, run once | — |
| One-command setup | `scripts/setup.mjs`: database (tracked like the Supabase CLI), free mode, secrets, functions, schedules, login emails (code in both templates), Brevo, all config files incl. `eas.json`; `admin`, `review`, `sites` | 🟡 run once on the live project | unit + db (`tests/setup.test.mjs`), end-to-end against a stand-in API |
| Store-review account with sample data | `node scripts/setup.mjs review <email>` | ✅ | db (sample book checked with the app's own due rules) |
| Account-deletion web page (Play) | `apps/admin/delete.html` | 🟡 fill [brackets] | — |
| Data in India | Supabase Mumbai region | 🟡 choose Mumbai when creating the project | — |

## Not built (decide whether they are needed for launch)

| Item | Source | Note |
| --- | --- | --- |
| Server push notifications (FCM) | Build requirements, tech stack | Not needed for dues: the phone schedules its own 9 am alerts (see Agent app). Server push would only add messages sent from the admin side. |
| Hindi / regional languages | Requirement item 16 | All text is English. Needs a translation layer (e.g. `i18n-js`) and translated strings. |
| Vehicle-number lookup | Build requirements (optional) | Only through a licensed data provider; RC scan covers quick entry today. |
| Sub-agent logins / agency teams | Plan doc, "later" | Sub-agents exist as records for commission splits only. |
| Families (grouping customers) | Build requirements, draft table list | Not in the approved prototype. |
| SMS login | Build requirements | Replaced by email code and Google on purpose (SMS costs money). |
| End-to-end UI tests (Maestro / Playwright) | Build requirements | Business-rule and database tests exist; add UI tests once screens are signed off. |

## Before release — test on a real phone

1. Sign up with email code; finish onboarding.
2. Add a customer, add a motor and a life policy; mark a premium paid; renew the motor policy.
3. Turn on airplane mode: add a customer, edit a policy; see the offline banner; turn it off and see "waiting to upload" clear.
4. Add a PAN photo and a policy PDF to a customer; open both; delete one.
5. Scan a real policy PDF and an RC photo; check every pre-filled field.
6. Import the client's Excel file; check counts and a few rows.
7. Share a poster to WhatsApp.
8. Tap "Turn on" for the 9 am alert on Home (allow notifications). Add a policy due tomorrow; next morning check
    the alert shows and opens Renewals. Lock the phone and check the names are hidden.
9. Export data (JSON and CSV).
10. Admin panel: extend a plan, edit a price, post an announcement; turn on support access in the app and open records; check the Audit log shows all of it.
11. Pay on the billing site in Razorpay test mode; check the app shows the new plan.
12. Delete the test account from Settings; check its files are gone in Storage.
