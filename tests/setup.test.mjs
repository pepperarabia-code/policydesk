// The one-command setup (scripts/setup.mjs): config-file edits, login settings, and the database steps run
// against a real in-memory Postgres (PGlite) the way the Supabase Management API runs them (one request = one
// multi-statement query). Run: npm test (from the policydesk folder).
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { dueItems, outstanding } from '../apps/mobile/src/lib/domain.ts';
import {
  APP_FILE, applyMigrations, authPatch, cleanToken, cronSql, githubRepo, latestApk, mergeAllowList, migrationFiles, parseRef, pickKeys, publicEnv,
  publishPages, readEnv, reviewSql, rowsOf, setEasEnv, setEnvVars, setSiteConfig, smtpKey, smtpLoginCheck, tokenHint
} from '../scripts/setup.mjs';
import { SUPABASE_STANDINS } from '../supabase/tests/standins.mjs';

const REF = 'abcdefghijklmnopqrst';
const URL_ = `https://${REF}.supabase.co`;

describe('config files', () => {
  test('finds the project ref in a URL, a dashboard link or on its own', () => {
    assert.equal(parseRef(URL_), REF);
    assert.equal(parseRef(`https://supabase.com/dashboard/project/${REF}/settings/api`), REF);
    assert.equal(parseRef(` ${REF.toUpperCase()} `), REF);
    assert.equal(parseRef('https://example.com'), null);
    assert.equal(parseRef(''), null);
  });

  test('.env: sets the two values, keeps comments and other settings', () => {
    const example = readFileSync(new URL('../apps/mobile/.env.example', import.meta.url), 'utf8');
    const out = setEnvVars(example, { EXPO_PUBLIC_SUPABASE_URL: URL_, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'eyJ$&key' });
    const env = readEnv(out);
    assert.equal(env.EXPO_PUBLIC_SUPABASE_URL, URL_);
    assert.equal(env.EXPO_PUBLIC_SUPABASE_ANON_KEY, 'eyJ$&key'); // "$&" must not be read as a replacement pattern
    assert.equal(env.EXPO_PUBLIC_GOOGLE_LOGIN, 'off');
    assert.match(out, /^# Copy to \.env/);
    assert.equal(readEnv(setEnvVars('A=1', { B: '2' })).B, '2');
  });

  test('admin and billing config.js get the URL and key', () => {
    for (const site of ['admin', 'billing']) {
      const out = setSiteConfig(readFileSync(new URL(`../apps/${site}/config.js`, import.meta.url), 'utf8'), URL_, 'anon-key');
      assert.match(out, new RegExp(`SUPABASE_URL: '${URL_}'`));
      assert.match(out, /SUPABASE_ANON_KEY: 'anon-key'/);
      assert.doesNotMatch(out, /YOUR-/);
    }
  });

  test('eas.json: cloud builds get the app settings (the .env file is not uploaded)', () => {
    const env = publicEnv({ EXPO_PUBLIC_SUPABASE_URL: URL_, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k', EXPO_PUBLIC_SUPPORT_WHATSAPP: '91XXXXXXXXXX', EXPO_PUBLIC_GOOGLE_LOGIN: 'off', OTHER: 'x' });
    assert.deepEqual(env, { EXPO_PUBLIC_SUPABASE_URL: URL_, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k', EXPO_PUBLIC_GOOGLE_LOGIN: 'off' });
    const eas = JSON.parse(setEasEnv(readFileSync(new URL('../apps/mobile/eas.json', import.meta.url), 'utf8'), env));
    for (const p of ['preview', 'production']) assert.equal(eas.build[p].env.EXPO_PUBLIC_SUPABASE_URL, URL_);
    assert.equal(eas.build.preview.android.buildType, 'apk'); // the rest of the profile is kept
    assert.equal(eas.build.production.autoIncrement, true);
  });

  test('picks the public and the secret key from the key list', () => {
    assert.deepEqual(pickKeys([{ name: 'anon', api_key: 'A', type: 'legacy' }, { name: 'service_role', api_key: 'S', type: 'legacy' }, { name: 'default', api_key: 'sb_publishable_x', type: 'publishable' }]), { anon: 'A', service: 'S' });
    assert.deepEqual(pickKeys([{ name: 'default', api_key: 'P', type: 'publishable' }]), { anon: 'P', service: undefined });
  });

  test('query answers become rows', () => {
    assert.deepEqual(rowsOf([{ a: 1 }]), [{ a: 1 }]);
    assert.deepEqual(rowsOf({}), []);
    assert.deepEqual(rowsOf(null), []);
  });
});

describe('login settings', () => {
  const fresh = { mailer_otp_length: 8, mailer_autoconfirm: true, uri_allow_list: 'exp://**', mailer_templates_confirmation_content: '<a href="{{ .ConfirmationURL }}">Confirm</a>', mailer_templates_magic_link_content: '<a href="{{ .ConfirmationURL }}">Log in</a>', rate_limit_email_sent: 2 };

  const brevo = { host: 'smtp-relay.brevo.com', port: 587, user: 'u', pass: 'p', from: 'codes@x.in' };

  test('without an email sender: 6-digit codes, confirm email on, the app redirect, and no template change', () => {
    const p = authPatch(fresh);
    assert.equal(p.mailer_otp_length, 6);
    assert.equal(p.mailer_autoconfirm, false);
    assert.equal(p.uri_allow_list, 'exp://**,policydesk://**');
    // Supabase refuses template changes on free projects that use its own sender (400), so none are sent
    assert.equal(p.mailer_templates_confirmation_content, undefined);
    assert.equal(p.mailer_templates_magic_link_content, undefined);
    assert.equal(p.smtp_host, undefined);
  });

  test('with an email sender: SMTP fields as strings, a higher hourly limit, and the code in both emails', () => {
    for (const p of [authPatch(fresh, { smtp: brevo }), authPatch({ ...fresh, smtp_host: 'smtp-relay.brevo.com' })]) {
      // a new agent gets "Confirm signup", a returning one "Magic link": the app asks for a code, so both need it
      assert.match(p.mailer_templates_confirmation_content, /\{\{ \.Token \}\}/);
      assert.match(p.mailer_templates_magic_link_content, /\{\{ \.Token \}\}/);
    }
    const p = authPatch(fresh, { smtp: brevo });
    assert.equal(p.smtp_port, '587');
    assert.equal(p.smtp_sender_name, 'PolicyDesk');
    assert.equal(p.rate_limit_email_sent, 100);
  });

  test('nothing to change when it is already set up', () => {
    const done = { ...fresh, smtp_host: 'smtp-relay.brevo.com', ...authPatch({ ...fresh, smtp_host: 'smtp-relay.brevo.com' }) };
    assert.deepEqual(authPatch(done), {});
    assert.deepEqual(authPatch({ ...fresh, ...authPatch(fresh) }), {});
    assert.equal(mergeAllowList('a, b', ['b', 'c']), 'a,b,c');
  });

  test('schedules use the project ref and keep the key in the vault', () => {
    const s = cronSql(REF, "key'with-quote");
    assert.match(s, new RegExp(`https://${REF}\\.supabase\\.co/functions/v1/send-reminders`));
    assert.doesNotMatch(s, /<PROJECT_REF>/);
    assert.match(s, /vault\.create_secret\('key''with-quote', 'service_role_key'\)/);
  });
});

/** A fresh database with Supabase's own pieces, and a `sql` that behaves like POST /database/query. */
async function database() {
  const db = new PGlite();
  await db.exec(SUPABASE_STANDINS);
  const sql = async (q) => {
    const res = await db.exec(q.replace(/create extension if not exists pgcrypto;/i, '')); // gen_random_uuid is built in
    return res.at(-1)?.rows ?? [];
  };
  return { db, sql };
}
const never = async () => { throw new Error('should not ask'); };

describe('database steps', () => {
  test('runs every migration once, records it like the Supabase CLI, and skips it next time', async () => {
    const { db, sql } = await database();
    const files = migrationFiles();
    const first = await applyMigrations(sql, files, never);
    assert.deepEqual(first.applied, files.map((f) => f.version));
    assert.equal((await sql('select count(*)::int as n from supabase_migrations.schema_migrations'))[0].n, files.length);
    assert.equal((await sql(`select to_regclass('public.documents') is not null as ok`))[0].ok, true);
    const again = await applyMigrations(sql, files, never);
    assert.deepEqual(again, { applied: [], marked: [] });
    await db.close();
  });

  test('a database set up by hand in the SQL Editor is recognised (after asking)', async () => {
    const { db, sql } = await database();
    const files = migrationFiles();
    for (const f of files.slice(0, 2)) await sql(f.body); // what the README used to say: paste and run
    const asked = [];
    const r = await applyMigrations(sql, files, async (q) => { asked.push(q); return true; });
    assert.equal(asked.length, 2); // one question per file that was run by hand
    assert.deepEqual(r.marked, files.slice(0, 2).map((f) => f.version));
    assert.deepEqual(r.applied, files.slice(2).map((f) => f.version));
    assert.equal((await sql('select count(*)::int as n from supabase_migrations.schema_migrations'))[0].n, files.length);
    await db.close();
  });

  test('a failing file changes nothing and stops the run', async () => {
    const { db, sql } = await database();
    const bad = [{ version: '20990101000000', name: 'bad', body: 'create table public.half_done (id int);\nselect no_such_function();' }];
    await assert.rejects(applyMigrations(sql, bad, never), /bad\.sql failed/);
    assert.equal((await sql(`select to_regclass('public.half_done') is null as gone`))[0].gone, true);
    assert.equal((await sql('select count(*)::int as n from supabase_migrations.schema_migrations'))[0].n, 0);
    await db.close();
  });

  test('free mode gives every agent full access', async () => {
    const { db, sql } = await database();
    await applyMigrations(sql, migrationFiles(), never);
    await sql(`insert into auth.users (id, email) values ('${randomUUID()}', 'a@test.in')`);
    await sql(readFileSync(new URL('../supabase/setup/free-mode.sql', import.meta.url), 'utf8'));
    const [a] = await sql(`select plan_expires_at > now() + interval '9 years' as long from public.agents`);
    assert.equal(a.long, true);
    const [col] = await sql(`select column_default from information_schema.columns where table_schema = 'public' and table_name = 'agents' and column_name = 'plan_expires_at'`);
    assert.match(col.column_default, /10 years/); // how the setup knows free mode is already on
    await db.close();
  });
});

describe('store-review account', () => {
  test('gets a yearly plan, is onboarded, and has a realistic book the app understands', async () => {
    const { db, sql } = await database();
    await applyMigrations(sql, migrationFiles(), never);
    const id = randomUUID();
    await sql(`insert into auth.users (id, email) values ('${id}', 'review@test.in')`);
    await sql(`insert into public.customers (agent_id, name, mobile) values ('${id}', 'Kept by the reviewer', '9000000000')`);
    await sql(reviewSql('Review@Test.in'));
    await sql(reviewSql('review@test.in')); // running it twice replaces the samples, it does not double them

    const [a] = await sql(`select plan, onboarded, status, plan_expires_at > now() + interval '360 days' as year from public.agents where id = '${id}'`);
    assert.deepEqual(a, { plan: 'yearly', onboarded: true, status: 'active', year: true });
    const [n] = await sql(`select (select count(*)::int from public.customers where agent_id = '${id}') as c, (select count(*)::int from public.policies where agent_id = '${id}') as p`);
    assert.deepEqual(n, { c: 6, p: 8 });

    // read the policies the way the app does (row columns + extra) and run the app's own rules on them
    const pols = (await sql(`select cat, mode, total, paid, renewed_to, extra, to_char(start_date, 'YYYY-MM-DD') as start, to_char(end_date, 'YYYY-MM-DD') as "end", to_char(maturity, 'YYYY-MM-DD') as maturity from public.policies where agent_id = '${id}'`))
      .map((r) => ({ ...r.extra, cat: r.cat, mode: r.mode, total: Number(r.total), paid: r.paid, renewedTo: r.renewed_to, start: r.start, end: r.end, maturity: r.maturity }));
    const due = dueItems(pols, 30);
    assert.ok(due.length >= 5, `expected several items due in 30 days, got ${due.length}`);
    assert.ok(due.some((x) => x.kind === 'Premium' && x.p.cat === 'life'), 'a life premium is due');
    assert.ok(due.some((x) => x.kind === 'Renewal' && x.date < new Date().toISOString().slice(0, 10)), 'one policy has expired');
    assert.deepEqual(outstanding(pols), []); // first premiums are marked paid, so nothing shows as unpaid
    await assert.rejects(sql(reviewSql('nobody@test.in')), /no login/);
    await db.close();
  });
});

describe('GitHub Pages', () => {
  test('reads the owner, repo and Pages address from a repo link, and nothing else', () => {
    assert.deepEqual(githubRepo('https://github.com/Asha-Agency/policydesk-web'), {
      owner: 'Asha-Agency', repo: 'policydesk-web', remote: 'https://github.com/Asha-Agency/policydesk-web.git', pages: 'https://asha-agency.github.io/policydesk-web/'
    });
    assert.equal(githubRepo(' git@github.com:asha/policydesk-web.git ').pages, 'https://asha.github.io/policydesk-web/');
    assert.equal(githubRepo('https://github.com/asha/policydesk-web.git/').repo, 'policydesk-web');
    assert.equal(githubRepo('https://github.com/asha/asha.github.io').pages, 'https://asha.github.io/');
    for (const bad of ['', 'https://gitlab.com/asha/web', 'https://github.com/asha', 'https://github.com/asha/web; del *', 'https://github.com/asha/web/tree/main']) assert.equal(githubRepo(bad), null, bad);
  });

  test('publishes both sites to an empty repo, replaces stray files, skips an unchanged upload', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'pd-pages-test-'));
    const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: 'pipe' });
    try {
      const remote = join(tmp, 'remote.git');
      git('init', '-q', '--bare', remote);
      assert.equal(publishPages(remote, 'tester', 'git', null), true);
      const files = () => git('--git-dir', remote, 'ls-tree', '-r', '--name-only', 'main').trim().split('\n');
      const list = files();
      for (const f of ['.nojekyll', 'index.html', 'admin/index.html', 'admin/config.js', 'admin/delete.html', 'admin/privacy.html', 'pay/index.html', 'pay/config.js', 'pay/legal.html', 'pay/privacy.html']) assert.ok(list.includes(f), f);
      // every link on the start page leads to a published file
      const home = git('--git-dir', remote, 'show', 'main:index.html');
      for (const [, href] of home.matchAll(/href="([^"]+)"/g)) assert.ok(list.includes(href.endsWith('/') ? `${href}index.html` : href), href);
      // a public repo must not show a personal email
      assert.equal(git('--git-dir', remote, 'log', '-1', '--format=%an <%ae>', 'main').trim(), 'tester <tester@users.noreply.github.com>');

      assert.equal(publishPages(remote, 'tester', 'git', null), false);

      const work = join(tmp, 'work');
      git('clone', '-q', '-b', 'main', remote, work);
      writeFileSync(join(work, 'stray.txt'), 'added on github.com');
      writeFileSync(join(work, 'CNAME'), 'pay.example.in'); // what GitHub writes when a custom domain is set
      git('-C', work, 'add', '-A');
      git('-C', work, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'stray');
      git('-C', work, 'push', '-q', 'origin', 'HEAD:main');
      assert.equal(publishPages(remote, 'tester', 'git', null), true);
      assert.ok(!files().includes('stray.txt'));
      assert.equal(git('--git-dir', remote, 'show', 'main:CNAME'), 'pay.example.in'); // the custom domain stays
    } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
  });

  test('publishes the newest signed APK under one fixed name, with a download button', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'pd-apk-test-'));
    const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: 'pipe' });
    try {
      const builds = join(tmp, 'builds');
      mkdirSync(builds);
      assert.equal(latestApk(builds), null);
      writeFileSync(join(builds, 'PolicyDesk-1.0.0.apk'), 'old');
      writeFileSync(join(builds, 'PolicyDesk-1.1.0.apk'), 'new app');
      writeFileSync(join(builds, 'PolicyDesk-1.2.0-NO-SERVER.apk'), 'test build, never published');
      utimesSync(join(builds, 'PolicyDesk-1.0.0.apk'), new Date(2026, 0, 1), new Date(2026, 0, 1));
      const apk = latestApk(builds);
      assert.equal(apk, join(builds, 'PolicyDesk-1.1.0.apk'));

      const remote = join(tmp, 'remote.git');
      git('init', '-q', '--bare', remote);
      assert.equal(publishPages(remote, 'tester', 'git', apk), true);
      assert.equal(git('--git-dir', remote, 'show', `main:${APP_FILE}`), 'new app');
      const home = git('--git-dir', remote, 'show', 'main:index.html');
      assert.match(home, new RegExp(`href="${APP_FILE}" download`));
      assert.match(home, /Version 1\.1\.0/);
      assert.equal(latestApk(join(tmp, 'missing')), null);
    } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
  });
});

describe('access token prompt', () => {
  const tok = `sbp_${'0123456789abcdef0123'.repeat(2)}`; // made up, same shape as a real one

  test('keeps a clean token and cleans what pasting adds', () => {
    assert.equal(cleanToken(tok), tok);
    assert.equal(cleanToken(`  ${tok}\r\n`), tok);
    assert.equal(cleanToken(`\x1b[200~${tok}\x1b[201~`), tok); // bracketed paste
    assert.equal(cleanToken(`"${tok}"`), tok);
    assert.equal(cleanToken(tok + tok), tok); // pasted twice
    assert.equal(cleanToken(`${tok.slice(0, 20)} ${tok.slice(20)}`), tok); // broken by a line wrap
  });

  test('rejects what is not a token and says why without showing it', () => {
    for (const bad of ['', 'sbp_', 'sbp_short', 'eyJhbGciOiJIUzI1NiJ9.e30.x', 'hello world']) assert.equal(cleanToken(bad), null, bad);
    assert.match(tokenHint('eyJhbGciOiJIUzI1NiJ9.e30.x'), /project API key/);
    assert.match(tokenHint('abc'), /does not start with sbp_, 3 characters/);
    const hint = tokenHint('sbp_secretpart');
    assert.match(hint, /14 characters arrived/);
    assert.ok(!hint.includes('secretpart'));
  });

  test('takes a Brevo SMTP key, cleans pasting, and refuses an API key without showing it', () => {
    const key = `xsmtpsib-${'0a1b2c3d'.repeat(8)}-ABCdef123456789z`; // made up, same shape as a real one
    assert.deepEqual(smtpKey(`\x1b[200~ ${key}\r\n\x1b[201~`), { key, problem: null });
    assert.match(smtpKey('').problem, /nothing was pasted/);
    assert.match(smtpKey(`xkeysib-${'0'.repeat(64)}`).problem, /API key/);
    const short = smtpKey('xsmtpsib-12');
    assert.match(short.problem, /11 characters/);
    assert.ok(!short.problem.includes('xsmtpsib'));
  });

  test('asks an SMTP server whether a login works, without sending mail', async () => {
    const said = [];
    const server = createServer((s) => {
      s.setEncoding('utf8');
      s.on('error', () => {}); // the check hangs up right after QUIT
      s.write('220 fake ready\r\n');
      let step = 0, user = '';
      s.on('data', (d) => {
        for (const line of d.split('\r\n').filter(Boolean)) {
          said.push(line);
          if (line.startsWith('EHLO')) s.write('250-fake\r\n250-PIPELINING\r\n250 AUTH LOGIN\r\n');
          else if (line === 'AUTH LOGIN') s.write('334 VXNlcm5hbWU6\r\n');
          else if (line === 'QUIT') s.end('221 bye\r\n');
          else if (step === 0) { user = Buffer.from(line, 'base64').toString(); step = 1; s.write('334 UGFzc3dvcmQ6\r\n'); }
          else if (step === 1) {
            step = 2;
            const ok = user === 'u@smtp-brevo.com' && Buffer.from(line, 'base64').toString() === 'right-key';
            s.write(ok ? '235 2.7.0 Authentication successful\r\n' : '535 5.7.8 Authentication failed\r\n');
          }
        }
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
      const check = (pass) => smtpLoginCheck({ host: '127.0.0.1', port, user: 'u@smtp-brevo.com', pass, starttls: false, timeoutMs: 5000 });
      assert.deepEqual(await check('right-key'), { ok: true, reply: '235 2.7.0 Authentication successful' });
      assert.deepEqual(await check('wrong-key'), { ok: false, reply: '535 5.7.8 Authentication failed' });
      assert.ok(!said.some((l) => /^(MAIL|RCPT|DATA)/.test(l)), 'never starts an email');
      await assert.rejects(smtpLoginCheck({ host: '127.0.0.1', port: 9, user: 'u', pass: 'p', starttls: false, timeoutMs: 4000 }));
    } finally { server.close(); }
  });
});
