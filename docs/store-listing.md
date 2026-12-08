# PolicyDesk — store listing draft

Draft text for Google Play and the App Store. Replace [brackets], check the final app name has passed a
trademark search, and keep the wording free of other apps' names.

## Listing text

**App name:** PolicyDesk — Insurance Agent CRM *(working name)*

**Short description (Play, 80 characters):**
Policies, renewals, leads and client files for insurance agents — in one app.

**Subtitle (App Store, 30 characters):** Policies & renewals for agents

**Full description:**

PolicyDesk keeps an insurance agent's whole book in one place: clients, life, health, motor, WC and SME
policies, premiums, renewals, claims, endorsements, leads and documents.

- Never miss a renewal: see every premium and renewal due in the next 30 days, and remind clients on
  WhatsApp in one tap. A 9 am alert on your phone on days something is due. Automatic WhatsApp reminders
  on paid plans.
- Add policies fast: scan a policy PDF or photo and PolicyDesk fills in the details for you to check.
  Scan an RC to add a vehicle in seconds.
- Bring your existing book: import clients and policies from Excel or CSV.
- Keep client files with you: policy copies, Aadhaar, PAN, RC and licence, stored privately.
- Life insurance report: live, matured, paid-up and lapsed policies at a glance.
- Commission and payments: commission report, payment outstanding and sub-agent shares.
- Grow your business: lead follow-ups, birthday and anniversary greetings, festival posters with your
  photo and contact.
- Works without internet: your data is on your phone and syncs when you are back online.

Your clients' data stays private to you and is stored in India. Built for agents and agencies in India.

**Category:** Business · **Contact:** [support email] · **Privacy policy:** [https://…/privacy.html]

## Review notes (both stores)

> PolicyDesk is a business tool sold by [your company] directly to insurance agents. Accounts and plans are
> purchased outside the app; the app contains no purchasing, prices or links to purchase. Free trial accounts
> can be created in the app. Demo account: [review@yourdomain.in] / [password] — use "Sign in with password"
> on the login screen.

Create the demo account with `node scripts/setup.mjs review review@yourdomain.in` (from the policydesk folder).
It sets the password you type, gives the account a yearly plan, and adds 5 sample customers and 8 policies with
renewals and premiums due in the coming days. Run it again the day before you submit, so the due dates are fresh.

## Google Play — Data safety answers

| Question | Answer |
| --- | --- |
| Does the app collect or share user data? | Collects: yes. Shares: no (data goes only to our own service providers, which Play does not count as sharing) |
| Encrypted in transit? | Yes |
| Can users request deletion? | Yes — in the app (Settings › Delete my account) and at [deletion web page or email] |
| Personal info | Name, email address, phone number, address, other info (PAN, GST, date of birth) — collected, required, for app functionality and account management |
| Financial info | Other financial info (premiums, commission, bank details for posters) — app functionality |
| Photos and files | Photos, files and docs (policy copies, KYC images) — optional, app functionality |
| App activity, device IDs, location, contacts | Not collected |

Account deletion URL is required on Play: use `https://<your admin site>/delete.html` (`apps/admin/delete.html`,
fill its [brackets] first). It explains the in-app option and gives a support email for people without the app.

**Permissions the app asks for:** camera and photos (scan a policy, profile photo), notifications (the 9 am due
alert, only after the agent turns it on). No microphone, location or contacts.

## App Store — privacy "nutrition label"

Data linked to the user, used for **App Functionality** only, no tracking:
Contact info (name, email, phone, physical address) · Financial info (other) · User content (photos, documents,
other user content) · Identifiers (user ID). Not collected: location, contacts, browsing, purchases, diagnostics.

## Screenshots to take (phone, portrait)

1. Home dashboard with totals and due list
2. Renewals & due premium with the WhatsApp remind button
3. Policy with AI — scan result pre-filled in the policy form
4. Customer page with policies and documents
5. Life insurance report
6. Excel import column matching
7. Festival poster with the agent's photo

Use demo data only — never real client names or numbers.
