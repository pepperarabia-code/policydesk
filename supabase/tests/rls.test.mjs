// Runs every migration in an in-memory Postgres (PGlite) and checks who can read and write what.
// Supabase's own pieces (auth.users, auth.uid(), storage, the API roles) are replaced by small
// stand-ins that behave the same way for these rules. Run: npm test (from the policydesk folder).
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { SUPABASE_STANDINS } from './standins.mjs';

const MIG = new URL('../migrations/', import.meta.url);


let db;
const A = randomUUID(), B = randomUUID(), ADMIN = randomUUID(), OLD = randomUUID();

/** Runs fn as a signed-in user (role authenticated), or as anon when uid is null, inside a transaction. */
async function as(uid, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return fn(tx);
  });
}
const rows = async (tx, sql, params) => (await tx.query(sql, params)).rows;
const fails = (p, re) => assert.rejects(p, re);

before(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STANDINS);
  for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(new URL(f, MIG), 'utf8').replace(/create extension if not exists pgcrypto;/i, ''); // gen_random_uuid is built in
    await db.exec(sql);
  }
  for (const [id, email] of [[A, 'a@test.in'], [B, 'b@test.in'], [ADMIN, 'admin@test.in'], [OLD, 'old@test.in']]) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  await db.query('insert into admins (user_id) values ($1)', [ADMIN]);
  // trial ended (agents_guard lets only admins and verified payments change expiry, so borrow the payment flag)
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('policydesk.payment', 'on', true)`);
    await tx.query(`update agents set plan_expires_at = now() - interval '1 day' where id = $1`, [OLD]);
  });
  assert.equal((await db.query('select agent_active($1) as on', [OLD])).rows[0].on, false);
});
after(() => db?.close());

describe('new accounts', () => {
  test('signing up creates an agent on the 14-day trial', async () => {
    const [a] = await rows(db, 'select plan, status, plan_expires_at > now() + interval \'13 days\' as fresh from agents where id = $1', [A]);
    assert.deepEqual(a, { plan: 'trial', status: 'active', fresh: true });
  });
  test('an agent cannot give themselves a plan, a longer expiry or reactivate', async () => {
    await as(A, (tx) => tx.query(`update agents set plan = 'yearly', plan_expires_at = now() + interval '10 years', status = 'active', name = 'Agent A' where id = $1`, [A]));
    const [a] = await rows(db, 'select plan, name, plan_expires_at < now() + interval \'15 days\' as unchanged from agents where id = $1', [A]);
    assert.deepEqual(a, { plan: 'trial', name: 'Agent A', unchanged: true });
  });
  test('an agent sees only their own profile', async () => {
    const list = await as(A, (tx) => rows(tx, 'select id from agents'));
    assert.deepEqual(list.map((r) => r.id), [A]);
  });
});

describe('agent records', () => {
  const cust = randomUUID(), pol = randomUUID();
  test('an agent saves customers and policies, and upserts them again', async () => {
    await as(A, async (tx) => {
      await tx.query(`insert into customers (id, agent_id, name, mobile) values ($1, $2, 'Anita', '9876543210')`, [cust, A]);
      await tx.query(`insert into policies (id, agent_id, customer_id, cat, policy_no, start_date, end_date, total) values ($1, $2, $3, 'motor', 'OG-1', current_date, current_date + 364, 12000)`, [pol, A, cust]);
      // what the app sends: upsert of the same rows
      await tx.query(`insert into customers (id, agent_id, name, mobile) values ($1, $2, 'Anita S', '9876543210') on conflict (id) do update set name = excluded.name`, [cust, A]);
    });
    const [c] = await rows(db, 'select name from customers where id = $1', [cust]);
    assert.equal(c.name, 'Anita S');
  });
  test('another agent cannot see, change or delete them', async () => {
    await as(B, async (tx) => {
      assert.equal((await rows(tx, 'select * from customers')).length, 0);
      assert.equal((await rows(tx, 'select * from policies')).length, 0);
      const up = await tx.query(`update customers set name = 'x' where id = $1`, [cust]); assert.equal(up.affectedRows, 0);
      const del = await tx.query('delete from policies where id = $1', [pol]); assert.equal(del.affectedRows, 0);
    });
  });
  test('another agent cannot write rows into someone else\'s book', async () => {
    await fails(as(B, (tx) => tx.query(`insert into customers (agent_id, name) values ($1, 'Planted')`, [A])), /row-level security/);
    await fails(as(B, (tx) => tx.query(`insert into customers (id, agent_id, name) values ($1, $2, 'Taken') on conflict (id) do update set name = excluded.name`, [cust, B])), /row-level security/);
  });
  test('signed-out visitors see nothing', async () => {
    assert.equal((await as(null, (tx) => rows(tx, 'select * from customers'))).length, 0);
    assert.equal((await as(null, (tx) => rows(tx, 'select * from agents'))).length, 0);
  });
  test('an expired account can read and delete but not add or edit', async () => {
    const c = randomUUID();
    await db.query(`insert into customers (id, agent_id, name) values ($1, $2, 'Before expiry')`, [c, OLD]);
    await as(OLD, async (tx) => assert.equal((await rows(tx, 'select * from customers')).length, 1));
    await fails(as(OLD, (tx) => tx.query(`insert into customers (agent_id, name) values ($1, 'New')`, [OLD])), /row-level security/);
    await fails(as(OLD, (tx) => tx.query(`update customers set name = 'Edited' where id = $1`, [c])), /row-level security/);
    await as(OLD, async (tx) => assert.equal((await tx.query('delete from customers where id = $1', [c])).affectedRows, 1));
  });
  test('deleting a customer removes their policies too', async () => {
    const c = randomUUID(), p = randomUUID();
    await as(A, async (tx) => {
      await tx.query(`insert into customers (id, agent_id, name) values ($1, $2, 'Temp')`, [c, A]);
      await tx.query(`insert into policies (id, agent_id, customer_id, cat) values ($1, $2, $3, 'health')`, [p, A, c]);
      await tx.query('delete from customers where id = $1', [c]);
    });
    assert.equal((await rows(db, 'select * from policies where id = $1', [p])).length, 0);
  });
});

describe('documents', () => {
  let cust, custB;
  before(async () => {
    cust = (await rows(db, 'select id from customers where agent_id = $1 limit 1', [A]))[0].id;
    custB = randomUUID();
    await db.query(`insert into customers (id, agent_id, name) values ($1, $2, 'B client')`, [custB, B]);
  });
  const doc = (uid, link, path) => as(uid, (tx) => tx.query(`insert into documents (agent_id, customer_id, kind, name, path, mime, size_bytes) values ($1, $2, 'PAN Card', 'pan.jpg', $3, 'image/jpeg', 1000)`, [uid, link, path]));
  test('an agent stores a file record in their own folder', async () => {
    await doc(A, cust, `${A}/docs/${randomUUID()}.jpg`);
    assert.equal((await as(A, (tx) => rows(tx, 'select * from documents'))).length, 1);
    assert.equal((await as(B, (tx) => rows(tx, 'select * from documents'))).length, 0);
  });
  test('the file must sit in the agent\'s own folder', async () => {
    await fails(doc(A, cust, `${B}/docs/${randomUUID()}.jpg`), /documents_own_folder/);
  });
  test('a file cannot be linked to another agent\'s customer', async () => {
    await fails(doc(A, custB, `${A}/docs/${randomUUID()}.jpg`), /row-level security/);
  });
  test('the plan\'s file limit is enforced', async () => {
    await db.query(`update plans set docs_limit = 2 where code = 'trial'`);
    await doc(A, cust, `${A}/docs/${randomUUID()}.jpg`); // second file: allowed
    await fails(doc(A, cust, `${A}/docs/${randomUUID()}.jpg`), /row-level security/);
    await db.query(`update plans set docs_limit = 25 where code = 'trial'`);
  });
  test('storage: own folder only, and only while the account is active', async () => {
    const put = (uid, name) => as(uid, (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('docs', $1)`, [name]));
    await put(A, `${A}/docs/x.pdf`);
    await fails(put(A, `${B}/docs/x.pdf`), /row-level security/);
    await fails(put(OLD, `${OLD}/docs/x.pdf`), /row-level security/);
    assert.equal((await as(B, (tx) => rows(tx, 'select * from storage.objects'))).length, 0);
    const [bucket] = await rows(db, `select file_size_limit, allowed_mime_types from storage.buckets where id = 'docs'`);
    assert.equal(Number(bucket.file_size_limit), 8 * 1024 * 1024);
    assert.ok(bucket.allowed_mime_types.includes('application/pdf'));
  });
});

describe('admin and support access', () => {
  test('an admin cannot read agents\' records directly, even with support access on', async () => {
    await as(A, (tx) => tx.query('update agents set allow_support = true where id = $1', [A]));
    assert.equal((await as(ADMIN, (tx) => rows(tx, 'select * from customers'))).length, 0);
    assert.equal((await as(ADMIN, (tx) => rows(tx, 'select * from policies'))).length, 0);
  });
  test('admin_support_view works only when the agent allowed it, and is logged', async () => {
    const before = (await rows(db, `select count(*)::int as n from audit_log where action = 'support_view'`))[0].n;
    const view = await as(ADMIN, async (tx) => (await rows(tx, 'select admin_support_view($1) as v', [A]))[0].v);
    assert.equal(view.customers.length, 1);
    assert.equal(view.policies.length, 1);
    assert.equal(view.documents, 2);
    const log = await rows(db, `select admin_id, agent_id from audit_log where action = 'support_view' order by id desc`);
    assert.equal(log.length, before + 1);
    assert.deepEqual(log[0], { admin_id: ADMIN, agent_id: A });
    await fails(as(ADMIN, (tx) => tx.query('select admin_support_view($1)', [B])), /has not turned on support access/);
  });
  test('agents and visitors cannot use admin functions', async () => {
    await fails(as(B, (tx) => tx.query('select admin_support_view($1)', [A])), /not allowed/);
    await fails(as(null, (tx) => tx.query('select admin_support_view($1)', [A])), /permission denied/);
    await fails(as(B, (tx) => tx.query(`select admin_set_plan($1, 'yearly')`, [B])), /not allowed/);
    assert.equal((await as(B, (tx) => rows(tx, 'select * from admin_agents()'))).length, 0);
    assert.equal((await as(B, (tx) => rows(tx, 'select * from audit_log'))).length, 0);
  });
  test('admin edits to plans and announcements are logged; agents cannot make them', async () => {
    await as(ADMIN, async (tx) => {
      await tx.query(`update plans set scans_per_month = 40 where code = 'monthly'`);
      await tx.query(`insert into announcements (title, body) values ('Diwali offer', 'Two months free')`);
    });
    const log = await rows(db, `select action, detail->>'title' as title from audit_log where action in ('plans_update', 'announcements_insert') order by id`);
    assert.deepEqual(log, [{ action: 'plans_update', title: 'Monthly' }, { action: 'announcements_insert', title: 'Diwali offer' }]);
    await as(B, (tx) => tx.query(`update plans set price_inr = 1 where code = 'monthly'`));
    assert.equal(Number((await rows(db, `select price_inr from plans where code = 'monthly'`))[0].price_inr), 199);
    await fails(as(B, (tx) => tx.query(`insert into announcements (title) values ('Spam')`)), /row-level security/);
  });
  test('admin_set_plan extends the plan and writes the audit log', async () => {
    await as(ADMIN, (tx) => tx.query(`select admin_set_plan($1, 'monthly')`, [B]));
    const [b] = await rows(db, `select plan, plan_expires_at > now() + interval '40 days' as extended from agents where id = $1`, [B]);
    assert.deepEqual(b, { plan: 'monthly', extended: true });
    const [log] = await rows(db, `select action, detail->>'plan' as plan from audit_log where agent_id = $1 order by id desc limit 1`, [B]);
    assert.deepEqual(log, { action: 'account_change', plan: 'monthly' });
  });
});

describe('payments', () => {
  test('a verified payment extends the plan once, even if reported twice', async () => {
    const order = 'order_' + randomUUID().slice(0, 8);
    await db.query(`insert into payments (agent_id, plan_code, amount_inr, razorpay_order_id) values ($1, 'yearly', 2200, $2)`, [OLD, order]);
    const first = (await rows(db, `select activate_payment($1, 'pay_1') as exp`, [order]))[0].exp;
    const second = (await rows(db, `select activate_payment($1, 'pay_1') as exp`, [order]))[0].exp;
    assert.equal(+first, +second);
    const [a] = await rows(db, `select plan, plan_expires_at > now() + interval '360 days' as extended from agents where id = $1`, [OLD]);
    assert.deepEqual(a, { plan: 'yearly', extended: true });
  });
  test('agents cannot mark their own payments paid or see others\' payments', async () => {
    await fails(as(A, (tx) => tx.query(`select activate_payment('x', 'y')`)), /permission denied/);
    await fails(as(A, (tx) => tx.query(`insert into payments (agent_id, plan_code, amount_inr, razorpay_order_id) values ($1, 'yearly', 1, 'fake')`, [A])), /row-level security/);
    assert.equal((await as(A, (tx) => rows(tx, 'select * from payments'))).length, 0);
  });
});
