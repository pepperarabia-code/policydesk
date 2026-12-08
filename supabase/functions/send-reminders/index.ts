// Daily WhatsApp reminders for premiums and renewals.
// Runs from a schedule (see supabase/setup/cron.sql) with the service-role key.
// Needs secrets WA_TOKEN, WA_PHONE_ID and an approved template WA_TEMPLATE (default "policy_reminder")
// with 5 body variables: {{1}} customer name, {{2}} policy type + number, {{3}} due date, {{4}} amount, {{5}} agent name + mobile.
import { addDays, admin, cors, fmtD, json, nextDue, todayIST } from '../_shared/util.ts';

const CAT: Record<string, string> = { life: 'Life', health: 'Health', motor: 'Motor', wc: 'WC', sme: 'SME' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const key = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (key !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return json({ error: 'forbidden' }, 403);
  const token = Deno.env.get('WA_TOKEN'), phoneId = Deno.env.get('WA_PHONE_ID'), template = Deno.env.get('WA_TEMPLATE') || 'policy_reminder';
  if (!token || !phoneId) return json({ skipped: 'WhatsApp is not connected yet (WA_TOKEN / WA_PHONE_ID missing).' });

  const db = admin(); const today = todayIST(); const month = today.slice(0, 7);
  const { data: agents } = await db.from('agents').select('id, name, mobile, plan, plan_expires_at, status, auto_remind, remind_days').eq('auto_remind', true).eq('status', 'active').gt('plan_expires_at', new Date().toISOString());
  const { data: plans } = await db.from('plans').select('code, whatsapp_per_month');
  const limit = Object.fromEntries((plans || []).map((p) => [p.code, p.whatsapp_per_month]));
  let sent = 0, failed = 0;

  for (const a of agents || []) {
    const allowance = limit[a.plan] || 0; if (!allowance) continue;
    const { data: use } = await db.from('usage').select('whatsapp').eq('agent_id', a.id).eq('month', month).maybeSingle();
    let left = allowance - (use?.whatsapp || 0); if (left <= 0) continue;
    const days = String(a.remind_days || '7,1').split(',').map((x) => parseInt(x.trim(), 10)).filter((n) => n >= 0 && n <= 60);
    const targets = new Map(days.map((d) => [addDays(today, d), d]));
    const { data: pols } = await db.from('policies').select('id, cat, mode, start_date, end_date, paid, total, policy_no, renewed_to, extra, customer:customers(name, mobile)').eq('agent_id', a.id).is('renewed_to', null);
    for (const p of pols || []) {
      if (left <= 0) break;
      const nd = nextDue(p); const due = nd && nd !== p.start_date ? nd : (p.cat !== 'life' ? p.end_date : null);
      if (!due || !targets.has(due)) continue;
      const cust: any = p.customer; let mob = String(cust?.mobile || '').replace(/\D/g, ''); if (mob.length === 10) mob = '91' + mob;
      if (mob.length < 12) continue;
      const daysBefore = targets.get(due)!;
      const { error: dup } = await db.from('reminders_log').insert({ agent_id: a.id, policy_id: p.id, due_date: due, days_before: daysBefore, status: 'sending' });
      if (dup) continue; // already sent for this due date
      const params = [cust?.name || 'Customer', `${CAT[p.cat]} policy ${p.policy_no || ''}`.trim(), fmtD(due), '₹' + Math.round(Number(p.total) || 0).toLocaleString('en-IN'), `${a.name}${a.mobile ? ' (' + a.mobile + ')' : ''}`];
      const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: mob, type: 'template', template: { name: template, language: { code: 'en' }, components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: t })) }] } })
      });
      const ok = r.ok; const detail = ok ? '' : (await r.text()).slice(0, 300);
      await db.from('reminders_log').update({ status: ok ? 'sent' : 'failed', detail }).eq('policy_id', p.id).eq('due_date', due).eq('days_before', daysBefore);
      if (ok) { sent++; left--; await db.rpc('bump_usage', { uid: a.id, kind: 'whatsapp', n: 1 }); } else failed++;
    }
  }
  return json({ sent, failed, date: today });
});
