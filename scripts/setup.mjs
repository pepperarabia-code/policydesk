#!/usr/bin/env node
// PolicyDesk — one-command setup. Run from the policydesk folder. Safe to run again: it skips what is done.
//
//   node scripts/setup.mjs                  set up or update the Supabase project and fill every config file
//   node scripts/setup.mjs email            connect or change the email sender for login codes (Brevo SMTP)
//   node scripts/setup.mjs smtp-check       ask Brevo whether an SMTP key works (no email is sent)
//   node scripts/setup.mjs admin <email>    make that login a platform admin (sign in to the app once first)
//   node scripts/setup.mjs review <email>   create the store-review login with a yearly plan and sample records
//   node scripts/setup.mjs pages <link>     put the admin panel and billing site online (GitHub Pages; <link> is
//                                           an empty public repo, e.g. https://github.com/you/policydesk-web)
//   node scripts/setup.mjs sites            the same on Cloudflare Pages instead
//
// Needs Node 22+ and a Supabase personal access token (supabase.com/dashboard/account/tokens). Set it as
// SUPABASE_ACCESS_TOKEN or paste it when asked; it is never written to disk. The script uses Supabase's
// Management API for the database, keys, secrets and login settings, and the Supabase CLI (through npx) to
// deploy the server functions.

import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import tls from 'node:tls';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const FUNCTIONS = ['scan-policy', 'delete-account', 'send-reminders', 'create-order', 'verify-payment', 'razorpay-webhook'];
const NO_JWT = new Set(['send-reminders', 'razorpay-webhook']); // called by the schedule and by Razorpay, not by a signed-in user
const SITES = [['apps/admin', 'policydesk-admin'], ['apps/billing', 'policydesk-pay']];
const PLACEHOLDER = /YOUR-|XXXX|yourdomain|your-admin-site/i;

// ---------------------------------------------------------------- pure helpers (tested in tests/setup.test.mjs)

/** SQL string literal. */
export const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Project ref from "https://abcd.supabase.co", a dashboard link or the bare ref. */
export function parseRef(s) {
  const t = String(s || '').trim();
  const m = t.match(/^https?:\/\/([a-z0-9]+)\.supabase\.(?:co|in)\b/i) || t.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i) || t.match(/^([a-z0-9]{15,40})$/i);
  return m ? m[1].toLowerCase() : null;
}

/** KEY=value lines of a .env file. */
export function readEnv(text) {
  const o = {};
  for (const line of String(text || '').split(/\r?\n/)) { const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].trim(); }
  return o;
}

/** Sets KEY=value lines in .env text, keeping comments and the other lines. */
export function setEnvVars(text, vars) {
  let out = String(text || '').replace(/\r\n/g, '\n');
  for (const [k, v] of Object.entries(vars)) {
    const re = new RegExp(`^${k}=.*$`, 'm');
    out = re.test(out) ? out.replace(re, () => `${k}=${v}`) : out.replace(/\n*$/, '\n') + `${k}=${v}\n`;
  }
  return out;
}

/** Fills SUPABASE_URL and SUPABASE_ANON_KEY in apps/admin/config.js or apps/billing/config.js. */
export function setSiteConfig(text, url, key) {
  return String(text).replace(/SUPABASE_URL:\s*'[^']*'/, () => `SUPABASE_URL: '${url}'`).replace(/SUPABASE_ANON_KEY:\s*'[^']*'/, () => `SUPABASE_ANON_KEY: '${key}'`);
}

/** The app settings an EAS build needs: every filled-in EXPO_PUBLIC_ value from apps/mobile/.env. */
export function publicEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([k, v]) => k.startsWith('EXPO_PUBLIC_') && v && !PLACEHOLDER.test(v)));
}

/**
 * Copies the app settings into eas.json. EAS builds run in the cloud and never see apps/mobile/.env
 * (it is git-ignored), so without this an APK opens on "Add your Supabase URL". These values are public:
 * they are inside every copy of the app anyway, and the database's access rules protect the data.
 */
export function setEasEnv(json, env) {
  const o = JSON.parse(json);
  o.build ??= {};
  for (const p of ['preview', 'production']) o.build[p] = { ...(o.build[p] || {}), env: { ...(o.build[p]?.env || {}), ...env } };
  return JSON.stringify(o, null, 2) + '\n';
}

/** Adds addresses to Supabase's comma-separated redirect allow list. */
export function mergeAllowList(current, add) {
  const s = new Set(String(current || '').split(',').map((x) => x.trim()).filter(Boolean));
  for (const a of add) s.add(a);
  return [...s].join(',');
}

/** anon (public) and service_role (secret) keys from GET /v1/projects/{ref}/api-keys. */
export function pickKeys(list) {
  const by = (n) => (list || []).find((k) => k.name === n)?.api_key;
  return { anon: by('anon') || (list || []).find((k) => k.type === 'publishable')?.api_key, service: by('service_role') };
}

/** Rows from a database/query answer (an array of rows; anything else means no rows). */
export const rowsOf = (x) => (Array.isArray(x) ? x : Array.isArray(x?.result) ? x.result : []);

export function migrationFiles(dir = at('supabase', 'migrations')) {
  return readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort().map((f) => {
    const [, version, name] = f.match(/^(\d+)_(.+)\.sql$/);
    return { version, name, body: readFileSync(path.join(dir, f), 'utf8') };
  });
}

/**
 * A Supabase personal access token (sbp_...) from pasted text, or null. Drops what terminals and copying add:
 * bracketed-paste markers, spaces, line breaks and quotes; keeps the first token if it was pasted twice.
 */
export function cleanToken(s) {
  const t = String(s || '').replace(/\x1b\[20[01]~/g, '').replace(/[\s'"`]/g, '');
  const first = t.split('sbp_').filter(Boolean)[0];
  return t.includes('sbp_') && first && /^(?:v\d+_)?[A-Za-z0-9]{32,}$/.test(first) ? `sbp_${first}` : null;
}

/** Says what is wrong with something that is not an access token, without showing it. */
export function tokenHint(s) {
  const t = String(s || '').replace(/\x1b\[20[01]~/g, '').trim();
  if (!t.includes('sbp_')) return /^eyJ/.test(t) ? 'that looks like a project API key; the access token starts with sbp_' : `it does not start with sbp_, ${t.length} characters arrived`;
  return `${t.length} characters arrived; a token is sbp_ and 40 more letters and digits`;
}

/** Owner, repo and GitHub Pages address from a GitHub repo link (https or ssh), or null. */
export function githubRepo(link) {
  const m = String(link || '').trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
  if (!m) return null;
  const [, owner, repo] = m, host = `https://${owner.toLowerCase()}.github.io/`;
  return { owner, repo, remote: `https://github.com/${owner}/${repo}.git`, pages: repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? host : `${host}${repo}/` };
}

export const APP_FILE = 'PolicyDesk.apk'; // one name for every version, so the download link never changes

/** The newest signed APK that build-apk.ps1 made (builds/PolicyDesk-<version>.apk), or null. Test builds are skipped. */
export function latestApk(dir = at('builds')) {
  if (!existsSync(dir)) return null;
  const apks = readdirSync(dir).filter((f) => /^PolicyDesk-\d+(\.\d+)*\.apk$/.test(f)).map((f) => path.join(dir, f));
  return apks.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] || null;
}

function pagesHome(app) {
  const download = app ? `<p><a class="btn" href="${APP_FILE}" download>Download the Android app</a><br>
<small>Version ${app.version}, ${app.mb} MB. Open the downloaded file to install. If the phone asks, allow installs from this browser.
If Google Play Protect says the app is unrecognised, tap More details, then Install anyway.</small></p>
` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>PolicyDesk</title>
<style>body{font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 20px;color:#13201b;line-height:1.6}
h1{color:#0E6B4F;margin-bottom:4px}a{color:#0E6B4F}li{margin:6px 0}small{color:#4a5a54}
.btn{display:inline-block;background:#0E6B4F;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;margin:8px 0}</style></head>
<body><h1>PolicyDesk</h1><p>The policy and renewal organiser for insurance agents.</p>
${download}<ul><li><a href="pay/">Plans and payment</a></li><li><a href="pay/legal.html">Terms, refunds and contact</a></li>
<li><a href="pay/privacy.html">Privacy policy</a></li><li><a href="admin/delete.html">Delete your account</a></li></ul>
</body></html>
`;
}

/**
 * Lays out the GitHub Pages site in dir: the admin panel in admin/, the billing site in pay/, the Android app (when
 * an APK is given) and a start page with its download button. Each new APK adds its size to the repo's history;
 * GitHub is fine with that for dozens of versions.
 */
export function buildPagesSite(dir, apk = null) {
  cpSync(at('apps', 'admin'), path.join(dir, 'admin'), { recursive: true });
  cpSync(at('apps', 'billing'), path.join(dir, 'pay'), { recursive: true });
  let app = null;
  if (apk) {
    copyFileSync(apk, path.join(dir, APP_FILE));
    app = { version: path.basename(apk).replace(/^PolicyDesk-|\.apk$/g, ''), mb: (statSync(apk).size / 1048576).toFixed(0) };
  }
  writeFileSync(path.join(dir, 'index.html'), pagesHome(app));
  writeFileSync(path.join(dir, '.nojekyll'), ''); // serve the files as they are
}

/**
 * Puts the two sites into the main branch of a GitHub repo (or any git remote). The repo holds only these
 * public web pages, never the code. Commits use the owner's GitHub "noreply" address, so no personal email
 * appears in a public repo. Returns false when nothing changed.
 */
export function publishPages(remote, owner, gitCmd = 'git', apk = latestApk()) {
  // no shell: the remote is user text. Clone and push show their output, and any GitHub sign-in prompt.
  const git = (args, cwd, show = false) => {
    const r = spawnSync(gitCmd, args, { cwd, encoding: 'utf8', stdio: show ? 'inherit' : 'pipe' });
    if (r.error || r.status !== 0) throw new Error(`git ${args[0]} failed${show ? ' (see the messages above)' : `: ${(r.stderr || r.error?.message || '').trim()}`}`);
    return r.stdout;
  };
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'policydesk-pages-'));
  try {
    const repo = path.join(tmp, 'repo');
    git(['clone', '-q', '--no-checkout', remote, repo], tmp, true);
    // work on main whatever the remote's default branch is (a new, empty repo has no branch yet)
    if (spawnSync(gitCmd, ['rev-parse', '--verify', '-q', 'refs/remotes/origin/main'], { cwd: repo }).status === 0) git(['checkout', '-q', '-B', 'main', 'origin/main'], repo);
    else git(['symbolic-ref', 'HEAD', 'refs/heads/main'], repo);
    // replace everything except CNAME, where GitHub keeps a custom domain set in Settings > Pages
    for (const f of readdirSync(repo)) if (f !== '.git' && f !== 'CNAME') rmSync(path.join(repo, f), { recursive: true, force: true, maxRetries: 5 });
    buildPagesSite(repo, apk);
    git(['add', '-A'], repo);
    if (!git(['status', '--porcelain'], repo).trim()) return false;
    git(['-c', `user.name=${owner}`, '-c', `user.email=${owner}@users.noreply.github.com`, 'commit', '-q', '-m', 'Publish the PolicyDesk web pages'], repo);
    git(['push', '-q', 'origin', 'HEAD:main'], repo, true);
    return true;
  } finally { try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch { /* a leftover temp folder is harmless */ } }
}

// Same table the Supabase CLI keeps, so `npx supabase db push` and `migration list` agree with this script later.
const TRACK = `create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text not null primary key);
alter table supabase_migrations.schema_migrations add column if not exists statements text[];
alter table supabase_migrations.schema_migrations add column if not exists name text;`;

/**
 * Runs the migration files the database has not had yet, in order. Each file and its "done" mark go in one
 * request, which Postgres runs as one transaction: a file either applies completely or not at all.
 * `confirm(question)` is asked when a file was evidently already run by hand in the SQL Editor.
 */
export async function applyMigrations(sql, files, confirm) {
  await sql(TRACK);
  const done = new Set((await sql('select version from supabase_migrations.schema_migrations')).map((r) => r.version));
  const applied = [], marked = [];
  for (const f of files) {
    if (done.has(f.version)) continue;
    const mark = `insert into supabase_migrations.schema_migrations (version, name) values (${lit(f.version)}, ${lit(f.name)}) on conflict (version) do nothing;`;
    try {
      await sql(`${f.body}\n;\n${mark}`);
      applied.push(f.version);
    } catch (e) {
      if (/already exists/i.test(String(e.message)) && (await confirm(`${f.version}_${f.name}.sql seems to have been run by hand in the SQL Editor already. Mark it as done and go on?`))) {
        await sql(mark); marked.push(f.version); continue;
      }
      throw new Error(`${f.version}_${f.name}.sql failed: ${e.message}`);
    }
  }
  return { applied, marked };
}

const CODE_EMAIL = (title) => `<h2>${title}</h2>
<p>Your PolicyDesk code is:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
<p>Type it in the app. If you did not ask for it, you can ignore this email.</p>`;

/**
 * Changes to the project's login settings (only what differs). A new agent gets the "Confirm signup" email and a
 * returning one the "Magic link" email; the app and the websites ask for a 6-digit code, so both must show it.
 */
export function authPatch(cfg, { smtp, redirects = [] } = {}) {
  const p = {};
  if (Number(cfg.mailer_otp_length) !== 6) p.mailer_otp_length = 6;
  if (cfg.mailer_autoconfirm !== false) p.mailer_autoconfirm = false; // "Confirm email" on
  const allow = mergeAllowList(cfg.uri_allow_list, ['policydesk://**', ...redirects]);
  if (allow !== String(cfg.uri_allow_list || '')) p.uri_allow_list = allow;
  // Supabase lets free projects change the emails only once they send through their own SMTP server (Brevo).
  // Until then its default emails carry a sign-in link but no code, so agents cannot sign in by email yet.
  const ownSender = Boolean(smtp || cfg.smtp_host);
  if (ownSender && !String(cfg.mailer_templates_confirmation_content || '').includes('.Token')) {
    p.mailer_templates_confirmation_content = CODE_EMAIL('Welcome to PolicyDesk'); p.mailer_subjects_confirmation = 'Your PolicyDesk code';
  }
  if (ownSender && !String(cfg.mailer_templates_magic_link_content || '').includes('.Token')) {
    p.mailer_templates_magic_link_content = CODE_EMAIL('Sign in to PolicyDesk'); p.mailer_subjects_magic_link = 'Your PolicyDesk code';
  }
  if (smtp) {
    Object.assign(p, { smtp_host: smtp.host, smtp_port: String(smtp.port), smtp_user: smtp.user, smtp_pass: smtp.pass, smtp_admin_email: smtp.from, smtp_sender_name: smtp.name || 'PolicyDesk' });
    if ((Number(cfg.rate_limit_email_sent) || 0) < 100) p.rate_limit_email_sent = 100;
  }
  return p;
}

/** A pasted Brevo SMTP key without what pasting adds, and what is wrong with it (never showing it). */
export function smtpKey(s) {
  const key = String(s || '').replace(/\x1b\[20[01]~/g, '').replace(/[\s'"`]/g, '');
  if (!key) return { key, problem: 'nothing was pasted' };
  if (/^xkeysib-/.test(key)) return { key, problem: 'that is a Brevo API key; the SMTP page makes a different one, the SMTP key' };
  if (key.length < 16) return { key, problem: `only ${key.length} characters arrived; the whole key is much longer` };
  return { key, problem: null };
}

/** Reads whole SMTP replies from a socket: a reply ends with the line that has a space after its 3-digit code. */
function smtpConversation(socket) {
  let buf = '', pending = null, failed = null;
  const settle = () => {
    if (!pending) return;
    const m = buf.match(/^(?:\d{3}-[^\r\n]*\r\n)*\d{3}(?: [^\r\n]*)?\r\n/);
    const p = pending;
    if (m) { buf = buf.slice(m[0].length); pending = null; p.resolve(m[0].trim()); }
    else if (failed) { pending = null; p.reject(failed); }
  };
  const onData = (d) => { buf += d; settle(); };
  const onEnd = () => { failed ||= new Error('the server closed the connection'); settle(); };
  const onError = (e) => { failed ||= e; settle(); };
  socket.setEncoding('utf8');
  socket.on('data', onData); socket.on('end', onEnd); socket.on('error', onError);
  return {
    reply: () => new Promise((resolve, reject) => { pending = { resolve, reject }; settle(); }),
    send: (line) => socket.write(`${line}\r\n`),
    release: () => { socket.off('data', onData); socket.off('end', onEnd); socket.off('error', onError); socket.on('error', () => {}); },
  };
}

/**
 * Asks an SMTP server whether it accepts this login (EHLO, STARTTLS, AUTH LOGIN), then quits: no email is sent.
 * Resolves { ok, reply } with the server's answer to the password; rejects when the server cannot be reached.
 */
export async function smtpLoginCheck({ host, port = 587, user, pass, starttls = true, timeoutMs = 20000 }) {
  const plain = net.connect(Number(port), host);
  let sock = plain;
  const timer = setTimeout(() => sock.destroy(new Error(`no answer from ${host}:${port} within ${timeoutMs / 1000} s`)), timeoutMs);
  try {
    let c = smtpConversation(plain);
    const expect = async (code) => { const r = await c.reply(); if (!r.startsWith(code)) throw new Error(`the server answered: ${r}`); return r; };
    await expect('220');
    c.send('EHLO policydesk-setup'); await expect('250');
    if (starttls) {
      c.send('STARTTLS'); await expect('220');
      c.release();
      sock = tls.connect({ socket: plain, servername: host });
      await new Promise((resolve, reject) => { sock.once('secureConnect', resolve); sock.once('error', reject); });
      c = smtpConversation(sock);
      c.send('EHLO policydesk-setup'); await expect('250');
    }
    c.send('AUTH LOGIN'); await expect('334');
    c.send(Buffer.from(user).toString('base64')); await expect('334');
    c.send(Buffer.from(pass).toString('base64'));
    const reply = await c.reply();
    c.send('QUIT');
    return { ok: reply.startsWith('235'), reply };
  } finally { clearTimeout(timer); sock.destroy(); plain.destroy(); }
}

/** Schedules: nightly admin totals and the 9 am WhatsApp job (supabase/setup/cron.sql), with the key in the vault. */
export function cronSql(ref, serviceKey) {
  const k = lit(serviceKey);
  return `create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
select vault.update_secret(id, ${k}) from vault.secrets where name = 'service_role_key';
select vault.create_secret(${k}, 'service_role_key') where not exists (select 1 from vault.secrets where name = 'service_role_key');
${readFileSync(at('supabase', 'setup', 'cron.sql'), 'utf8').replaceAll('<PROJECT_REF>', ref)}`;
}

/**
 * Store-review account: onboarded, yearly plan for a year, and a small realistic book (5 customers, 8 policies)
 * with renewals and premiums due in the next weeks, one expired policy and a birthday this week.
 * Running it again replaces the sample records (they carry extra.demo = true) and leaves anything else alone.
 */
export function reviewSql(email) {
  const e = lit(String(email).trim().toLowerCase());
  const D = (n) => `to_char(d ${n < 0 ? '-' : '+'} ${Math.abs(n)}, 'YYYY-MM-DD')`;
  const pol = (c, cat, no, insurer, holder, mode, start, end, net, gst, comm, extra, paidStart = true) => {
    const total = Math.round(net * (1 + gst / 100) * 100) / 100;
    return `(uid, ${c}, '${cat}', '${no}', '${insurer}', '${holder}', '${mode}', d + ${start}, ${end === null ? 'null' : `d + ${end}`}, ${net}, ${gst}, ${total}, ${comm}, ${Math.round(net * comm) / 100}, ${paidStart ? `array[${D(start)}]` : `'{}'`}, '${JSON.stringify({ demo: true, ...extra })}'::jsonb)`;
  };
  return `do $$
declare uid uuid; d date := current_date; c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid;
begin
  select id into uid from auth.users where lower(email) = ${e};
  if uid is null then raise exception 'There is no login for %', ${e}; end if;
  perform set_config('policydesk.payment', 'on', true); -- lets this change the plan past the agents_guard trigger
  update public.agents set name = coalesce(nullif(name, ''), 'Review Agent'), mobile = coalesce(nullif(mobile, ''), '9876500000'),
    agency = coalesce(nullif(agency, ''), 'Demo Insurance Services'), email = ${e}, onboarded = true, status = 'active',
    plan = 'yearly', plan_expires_at = greatest(plan_expires_at, now() + interval '1 year') where id = uid;
  delete from public.customers where agent_id = uid and extra->>'demo' = 'true'; -- their policies go with them
  insert into public.customers (agent_id, name, mobile, email, dob, extra) values (uid, 'Anita Sharma', '9876500001', 'anita@example.com', date '1986-03-12', '{"demo":true,"city":"Pune","state":"Maharashtra","gender":"Female"}') returning id into c1;
  insert into public.customers (agent_id, name, mobile, dob, extra) values (uid, 'Rahul Verma', '9876500002', (d + 4 - interval '41 years')::date, '{"demo":true,"city":"Mumbai","state":"Maharashtra","gender":"Male"}') returning id into c2;
  insert into public.customers (agent_id, type, name, mobile, extra) values (uid, 'corp', 'Sunrise Traders', '9876500003', '{"demo":true,"city":"Ahmedabad","state":"Gujarat","contact":"Mehul Shah"}') returning id into c3;
  insert into public.customers (agent_id, name, mobile, dob, extra) values (uid, 'Priya Nair', '9876500004', date '1992-11-02', '{"demo":true,"city":"Kochi","state":"Kerala","gender":"Female"}') returning id into c4;
  insert into public.customers (agent_id, name, mobile, dob, extra) values (uid, 'Mohammed Khan', '9876500005', date '1978-07-21', '{"demo":true,"city":"Hyderabad","state":"Telangana","gender":"Male"}') returning id into c5;
  insert into public.policies (agent_id, customer_id, cat, policy_no, insurer, holder, mode, start_date, end_date, net, gst_pct, total, comm_pct, commission, paid, extra) values
    ${[
      pol('c1', 'motor', 'OG-25-1801-4410', 'ICICI Lombard', 'Anita Sharma', 'Yearly', -358, 6, 10550, 18, 15, { motor: { vehicleNo: 'MH12AB1234', vtype: 'Private Car', make: 'Maruti Swift', year: '2021', cover: 'Comprehensive', fuel: 'Petrol', idv: '520000', ncb: '25' } }),
      pol('c1', 'health', 'SH-P-77812', 'Star Health', 'Anita Sharma', 'Yearly', -200, 164, 21400, 18, 12, { plan: 'Family Health Optima', health: { floater: 'Family Floater', members: '3', sumInsured: '1000000', names: 'Self, spouse, son' } }),
      pol('c2', 'life', '908812345', 'LIC of India', 'Rahul Verma', 'Quarterly', -85, null, 6250, 4.5, 25, { plan: 'Jeevan Anand', ptype: 'Endowment', term: '20', ppt: '20', life: { sumAssured: '1000000' } }),
      pol('c2', 'motor', 'GD-2W-551902', 'Go Digit', 'Rahul Verma', 'Yearly', -375, -11, 1850, 18, 10, { motor: { vehicleNo: 'MH14XY9876', vtype: 'Two Wheeler', make: 'Honda Activa', year: '2019', cover: 'Comprehensive', fuel: 'Petrol' } }),
      pol('c3', 'sme', 'NIA-SP-220931', 'New India Assurance', 'Sunrise Traders', 'Yearly', -325, 39, 18200, 18, 12.5, { plan: 'Shopkeeper package' }),
      pol('c3', 'wc', 'UII-WC-71820', 'United India Insurance', 'Sunrise Traders', 'Yearly', -275, 89, 9600, 18, 10, { wc: { employees: '12', wages: '18000', occupation: 'Warehouse loading' } }),
      pol('c4', 'health', 'CH-IND-30981', 'Care Health', 'Priya Nair', 'Yearly', -363, 1, 11800, 18, 12, { plan: 'Care Supreme', health: { floater: 'Individual', members: '1', sumInsured: '500000' } }),
      pol('c5', 'life', 'HDFC-C2P-88120', 'HDFC Life', 'Mohammed Khan', 'Half-Yearly', -170, null, 24000, 4.5, 20, { plan: 'Click 2 Protect', ptype: 'Term', term: '25', ppt: '25', life: { sumAssured: '5000000' } })
    ].join(',\n    ')};
  update public.policies set maturity = start_date + interval '20 years', end_date = start_date + interval '20 years' where agent_id = uid and cat = 'life' and extra->>'demo' = 'true';
end $$;`;
}

// ---------------------------------------------------------------- talking to the person running it

let rl, muted = false;
// readline echoes what is typed to its output; this output drops the echo while a secret is typed
const screen = new Writable({ write(chunk, enc, cb) { if (!muted) process.stdout.write(chunk, enc); cb(); } });
function prompt() {
  rl ??= createInterface({ input: process.stdin, output: screen, terminal: !!process.stdin.isTTY });
  return rl;
}
async function ask(q, def = '') { const a = (await prompt().question(def ? `${q} [${def}]: ` : `${q}: `)).trim(); return a || def; }
async function yes(q, def = true) { const a = (await ask(`${q} (${def ? 'Y/n' : 'y/N'})`)).toLowerCase(); return a ? a.startsWith('y') : def; }
async function secret(q) {
  process.stdout.write(`${q} (typing is hidden, blank to skip): `);
  muted = true;
  try { return (await prompt().question('')).trim(); } finally { muted = false; process.stdout.write('\n'); }
}
const say = (s = '') => console.log(s);
const step = (s) => console.log(`\n== ${s}`);
const todo = [];

function run(cmd, args, env = {}) {
  say(`> ${cmd} ${args.join(' ')}`);
  const opts = { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } };
  // on Windows npx is a .cmd file, which needs the shell; the arguments here are fixed words, never user text
  const r = process.platform === 'win32' ? spawnSync([cmd, ...args].join(' '), { ...opts, shell: true }) : spawnSync(cmd, args, opts);
  return r.status === 0;
}

// ---------------------------------------------------------------- Supabase Management API

function client(token, base = process.env.PD_SUPABASE_API || 'https://api.supabase.com') {
  async function api(method, p, body) {
    const r = await fetch(base + p, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) throw new Error(`${r.status} ${typeof data === 'string' ? data : data?.message || JSON.stringify(data)}`.slice(0, 600));
    return data;
  }
  return api;
}

async function connect() {
  let token = '', api, projects;
  for (let tries = 0; !projects; tries++) {
    let typed = tries === 0 ? process.env.SUPABASE_ACCESS_TOKEN : '';
    if (!typed) {
      if (tries === 0) say('Create a personal access token at https://supabase.com/dashboard/account/tokens (name it "policydesk setup").');
      typed = await secret('Supabase access token');
    }
    if (!typed) throw new Error('A Supabase access token is needed.');
    token = cleanToken(typed);
    if (!token) say(`  That is not a Supabase access token (${tokenHint(typed)}). Copy it again from the Supabase page and paste it once.`);
    else {
      api = client(token);
      try { projects = await api('GET', '/v1/projects'); }
      catch (e) { if (!/^401\b/.test(e.message)) throw e; say('  Supabase did not accept that token: it may be deleted, or only part of it was copied. Make a new one and paste it.'); }
    }
    if (!projects && tries >= 2) throw new Error('No working access token after 3 tries.');
  }
  const fromEnv = parseRef(readEnv(read('apps', 'mobile', '.env')).EXPO_PUBLIC_SUPABASE_URL);
  const def = fromEnv && !PLACEHOLDER.test(fromEnv) ? fromEnv : projects.length === 1 ? projects[0].id || projects[0].ref : '';
  if (projects.length) say(`Your projects: ${projects.map((p) => `${p.name} (${p.id || p.ref}, ${p.region})`).join('; ')}`);
  else say('No Supabase project yet: create one at https://supabase.com/dashboard/new (region: Mumbai, ap-south-1), then run this again.');
  const ref = parseRef(await ask('Project URL or reference', def));
  if (!ref) throw new Error('That is not a Supabase project URL or reference.');
  const proj = projects.find((p) => (p.id || p.ref) === ref);
  if (proj && proj.region && proj.region !== 'ap-south-1') say(`Note: this project is in ${proj.region}. For data in India, PolicyDesk's plan uses Mumbai (ap-south-1).`);
  const keys = pickKeys(await api('GET', `/v1/projects/${ref}/api-keys?reveal=true`));
  if (!keys.anon || !keys.service) throw new Error('Could not read the project keys (anon and service_role). Check the token belongs to the project owner.');
  const sql = async (query) => rowsOf(await api('POST', `/v1/projects/${ref}/database/query`, { query }));
  return { token, api, ref, url: `https://${ref}.supabase.co`, keys, sql };
}

const read = (...p) => (existsSync(at(...p)) ? readFileSync(at(...p), 'utf8') : '');
const write = (p, text) => { writeFileSync(at(...p), text); say(`  wrote ${p.join('/')}`); };

function writeConfigs(url, anon) {
  const envText = read('apps', 'mobile', '.env') || read('apps', 'mobile', '.env.example');
  const env = setEnvVars(envText, { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_ANON_KEY: anon });
  write(['apps', 'mobile', '.env'], env);
  for (const [dir] of SITES) write([...dir.split('/'), 'config.js'], setSiteConfig(read(...dir.split('/'), 'config.js'), url, anon));
  write(['apps', 'mobile', 'eas.json'], setEasEnv(read('apps', 'mobile', 'eas.json'), publicEnv(readEnv(env))));
}

// ---------------------------------------------------------------- commands

async function setup() {
  say('PolicyDesk setup. Each step can be run again safely; press Enter to accept the value in [brackets].');
  const c = await connect();

  step('App and website settings');
  writeConfigs(c.url, c.keys.anon);

  step('Database');
  const files = migrationFiles();
  const { applied, marked } = await applyMigrations(c.sql, files, (q) => yes(q, false));
  say(applied.length || marked.length ? `  ran ${applied.join(', ') || 'none'}${marked.length ? `; marked as already done: ${marked.join(', ')}` : ''}` : `  up to date (${files.length} files)`);

  const free = (await c.sql(`select column_default from information_schema.columns where table_schema = 'public' and table_name = 'agents' and column_name = 'plan_expires_at'`))[0]?.column_default || '';
  if (/10 years/.test(free)) say('  free mode is on (everyone has full access; run supabase/setup/free-mode-off.sql to start charging)');
  else if (await yes('Start in free mode? Every agent gets full access and no payment is asked for. You can switch payments on later.', true)) {
    await c.sql(readFileSync(at('supabase', 'setup', 'free-mode.sql'), 'utf8')); say('  free mode on');
  }

  step('Server secrets');
  const have = new Set((await c.api('GET', `/v1/projects/${c.ref}/secrets`)).map((s) => s.name));
  const add = [];
  if (have.has('ANTHROPIC_API_KEY')) say('  ANTHROPIC_API_KEY is set');
  else {
    say('AI policy scan needs an Anthropic API key (console.anthropic.com > API keys; billed per scan).');
    const k = process.env.ANTHROPIC_API_KEY || (await secret('Anthropic API key'));
    if (k) add.push({ name: 'ANTHROPIC_API_KEY', value: k }); else todo.push('Add the Anthropic API key for AI scans: run this script again.');
  }
  if (add.length) { await c.api('POST', `/v1/projects/${c.ref}/secrets`, add); say(`  saved ${add.map((s) => s.name).join(', ')}`); }
  say('  Razorpay and WhatsApp keys come later (README sections 3 and "WhatsApp reminders").');

  step('Server functions');
  if (await yes('Deploy the 6 server functions now (takes a few minutes)?', true)) {
    // Supabase CLI 3: --remote picks the project, --use-api bundles without Docker, --yes answers its confirmation
    const failed = FUNCTIONS.filter((f) => !run('npx', ['--yes', 'supabase@3', 'functions', 'deploy', f, `--remote=${c.ref}`, '--use-api', '--yes', ...(NO_JWT.has(f) ? ['--no-verify-jwt'] : [])], { SUPABASE_ACCESS_TOKEN: c.token }));
    if (failed.length) todo.push(`Deploy these functions again: ${failed.join(', ')} (run this script again, or see README section 3).`);
  } else todo.push('Deploy the server functions (run this script again).');

  step('Schedules (nightly totals, 9 am reminders)');
  try { await c.sql(cronSql(c.ref, c.keys.service)); say('  scheduled'); }
  catch (e) { todo.push(`Schedules failed (${e.message}). Turn on pg_cron and pg_net in Database > Extensions, then run this script again.`); }

  await loginEmails(c);

  step('Platform admin');
  const adminEmail = await ask('Your email for the admin panel (sign in to the app once first; blank to skip)');
  if (adminEmail) await makeAdmin(c, adminEmail); else todo.push('Make yourself admin after your first sign-in: node scripts/setup.mjs admin you@example.com');

  step('Done');
  say(`Project: ${c.url}`);
  say('Next:');
  say('  1. Phone test now:     cd apps\\mobile  then  npm install  then  npx expo start   (scan the QR code with Expo Go)');
  say('  2. Installable APK:    powershell -ExecutionPolicy Bypass -File scripts\\build-apk.ps1');
  say('  3. Admin panel online: node scripts/setup.mjs pages https://github.com/<you>/policydesk-web');
  say('  4. Store review login: node scripts/setup.mjs review review@yourdomain.in');
  if (todo.length) { say('\nStill to do:'); todo.forEach((t) => say(`  - ${t}`)); }
}

// change: ask for new sender details even when one is already connected (the "email" command)
async function loginEmails(c, { change = false } = {}) {
  step('Login emails');
  const cfg = await c.api('GET', `/v1/projects/${c.ref}/config/auth`);
  let smtp = null;
  if (cfg.smtp_host && !change) say(`  sending through ${cfg.smtp_host}`);
  else {
    if (cfg.smtp_host) say(`  now sending through ${cfg.smtp_host} as ${cfg.smtp_admin_email}; leave the login blank to keep it.`);
    else say("Supabase's own email sender only reaches your team. For agents, use a free Brevo account (Brevo > SMTP & API > SMTP).");
    const user = (await ask('Brevo SMTP login (the Login shown on that page, ends in @smtp-brevo.com; blank to skip)')).replace(/\s/g, '');
    if (user) {
      let pass = '';
      for (let tries = 0; !pass; tries++) {
        const { key, problem } = smtpKey(await secret('Brevo SMTP key'));
        if (!problem) pass = key;
        else if (tries >= 2) throw new Error(`No usable SMTP key after 3 tries (${problem}).`);
        else say(`  That is not an SMTP key (${problem}). Copy it again and paste it once.`);
      }
      const from = (await ask('Send codes from (a sender address verified in Brevo > Senders)')).replace(/\s/g, '');
      if (!/^[^@]+@[^@]+\.[^@]+$/.test(from)) throw new Error('That is not an email address. Nothing was changed.');
      smtp = { host: await ask('SMTP server', 'smtp-relay.brevo.com'), port: await ask('Port', '587'), user, pass, from, name: 'PolicyDesk' };
    } else if (!cfg.smtp_host) todo.push('Connect an email sender (Brevo): node scripts/setup.mjs email. Until then login emails have no code, so nobody can sign in by email (Sign in with password still works).');
  }
  const patch = authPatch(cfg, { smtp });
  if (Object.keys(patch).length) { await c.api('PATCH', `/v1/projects/${c.ref}/config/auth`, patch); say(`  updated: ${Object.keys(patch).filter((k) => k !== 'smtp_pass').join(', ')}`); }
  else say('  already set (6-digit codes, confirm email, app redirect)');
  if (smtp) say('  Test it: sign in to the app with any email address; the code should arrive within a minute (check spam the first time).');
}

// Answers "is this the right SMTP key?" before it goes into Supabase, where it can no longer be seen.
async function smtpCheck(login) {
  const user = (login || await ask('Brevo SMTP login (the Login on Brevo > SMTP & API > SMTP)')).replace(/\s/g, '');
  const { key, problem } = smtpKey(await secret('SMTP key to check'));
  if (problem) throw new Error(`That is not an SMTP key (${problem}).`);
  say('Asking smtp-relay.brevo.com whether it accepts this login (no email is sent)...');
  const r = await smtpLoginCheck({ host: 'smtp-relay.brevo.com', port: 587, user, pass: key });
  if (r.ok) say('  Brevo ACCEPTED this key. Paste the same key into Supabase > Authentication > Emails > SMTP Settings > Password, then Save changes.');
  else say(`  Brevo REFUSED this key: ${r.reply}\n  Make a new key on Brevo's SMTP page and copy it with the copy button in the window that shows it once.`);
}

async function makeAdmin(c, email) {
  const r = await c.sql(`insert into public.admins (user_id) select id from auth.users where lower(email) = ${lit(email.trim().toLowerCase())} on conflict do nothing returning user_id`);
  const known = (await c.sql(`select 1 from auth.users where lower(email) = ${lit(email.trim().toLowerCase())}`)).length;
  if (r.length) say(`  ${email} is now a platform admin`);
  else if (known) say(`  ${email} was already an admin`);
  else { say(`  no login for ${email} yet`); todo.push(`Sign in to the app once with ${email}, then: node scripts/setup.mjs admin ${email}`); }
}

async function review(c, email) {
  if (!email) throw new Error('Usage: node scripts/setup.mjs review review@yourdomain.in');
  say('Apple and Google reviewers sign in with this email and password ("Sign in with password" on the login screen).');
  const pw = await secret('Password for the review login (8+ characters)');
  if (pw.length < 8) throw new Error('Use at least 8 characters.');
  const auth = { apikey: c.keys.service, Authorization: `Bearer ${c.keys.service}`, 'Content-Type': 'application/json' };
  const r = await fetch(`${c.url}/auth/v1/admin/users`, { method: 'POST', headers: auth, body: JSON.stringify({ email, password: pw, email_confirm: true }) });
  if (!r.ok) {
    const [row] = await c.sql(`select id from auth.users where lower(email) = ${lit(email.trim().toLowerCase())}`);
    if (!row) throw new Error(`Could not create the login: ${r.status} ${(await r.text()).slice(0, 300)}`);
    const u = await fetch(`${c.url}/auth/v1/admin/users/${row.id}`, { method: 'PUT', headers: auth, body: JSON.stringify({ password: pw, email_confirm: true }) });
    if (!u.ok) throw new Error(`Could not set the password: ${u.status} ${(await u.text()).slice(0, 300)}`);
    say('  the login existed; password updated');
  } else say('  login created');
  await c.sql(reviewSql(email));
  say('  yearly plan for one year, 5 sample customers and 8 policies (renewals and premiums due soon, one expired)');
  say('Put this email and password in the review notes of both stores (see docs/store-listing.md).');
}

async function sites() {
  for (const [dir] of SITES) if (PLACEHOLDER.test(read(...dir.split('/'), 'config.js'))) throw new Error(`${dir}/config.js is not filled in yet: run node scripts/setup.mjs first.`);
  say('This uses Cloudflare\'s wrangler tool; the first time it opens your browser to sign in to Cloudflare.');
  for (const [dir, name] of SITES) {
    run('npx', ['--yes', 'wrangler@latest', 'pages', 'project', 'create', name, '--production-branch', 'main']); // fails harmlessly if it exists
    if (!run('npx', ['--yes', 'wrangler@latest', 'pages', 'deploy', dir, '--project-name', name, '--branch', 'main', '--commit-dirty=true'])) todo.push(`Upload ${dir} again: node scripts/setup.mjs sites`);
  }
  if (/\[[A-Za-z ]+\]/.test(read('apps', 'billing', 'legal.html') + read('apps', 'admin', 'privacy.html') + read('apps', 'admin', 'delete.html'))) say('\nReminder: fill the [brackets] in privacy.html, legal.html and delete.html, have a lawyer check them, and run this again.');
  if (todo.length) todo.forEach((t) => say(`  - ${t}`));
}

async function pages(link) {
  const gh = githubRepo(link);
  if (!gh) throw new Error('Usage: node scripts/setup.mjs pages https://github.com/<you>/policydesk-web  (an empty PUBLIC repo you created on github.com)');
  for (const [dir] of SITES) if (PLACEHOLDER.test(read(...dir.split('/'), 'config.js'))) throw new Error(`${dir}/config.js is not filled in yet: run node scripts/setup.mjs first.`);
  say(`Publishing the admin panel and payment page to ${gh.remote}`);
  say('The first time, Git opens a GitHub sign-in window: sign in there.');
  const apk = latestApk();
  say(apk ? `  with the Android app: builds/${path.basename(apk)}` : '  no APK in builds/ yet, so no app download (make one with scripts\\build-apk.ps1, then run this again)');
  const changed = publishPages(gh.remote, gh.owner, 'git', apk);
  say(changed ? '  uploaded' : '  no changes since the last upload');
  say(`\nFirst time only: on GitHub open ${gh.owner}/${gh.repo} > Settings > Pages > "Deploy from a branch" > main, / (root) > Save.`);
  say('(Free GitHub accounts serve Pages only from a public repo.) A minute after each upload the pages are live:');
  if (apk) say(`  Android app:     ${gh.pages}${APP_FILE}   (share this link; it stays the same for every new version)`);
  say(`  Admin panel:     ${gh.pages}admin/`);
  say(`  Payment page:    ${gh.pages}pay/`);
  say(`  Privacy policy:  ${gh.pages}pay/privacy.html`);
  say(`  Terms & refunds: ${gh.pages}pay/legal.html`);
  say(`  Delete account:  ${gh.pages}admin/delete.html`);
  if (/\[[A-Za-z ]+\]/.test(read('apps', 'billing', 'legal.html') + read('apps', 'admin', 'privacy.html') + read('apps', 'admin', 'delete.html'))) say('\nReminder: fill the [brackets] in privacy.html, legal.html and delete.html, have a lawyer check them, and run this again.');
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (!cmd) await setup();
    else if (cmd === 'admin') { if (!arg) throw new Error('Usage: node scripts/setup.mjs admin you@example.com'); await makeAdmin(await connect(), arg); }
    else if (cmd === 'review') await review(await connect(), arg);
    else if (cmd === 'smtp-check') await smtpCheck(arg);
    else if (cmd === 'email') { await loginEmails(await connect(), { change: true }); todo.forEach((t) => say(`  - ${t}`)); }
    else if (cmd === 'sites') await sites();
    else if (cmd === 'pages') await pages(arg);
    else throw new Error(`Unknown command "${cmd}". Use: (nothing), email, smtp-check [login], admin <email>, review <email>, pages <github repo link> or sites.`);
  } catch (e) {
    console.error(`\nStopped: ${e.message}`);
    process.exitCode = 1;
  } finally { rl?.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
