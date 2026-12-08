// Creates a Razorpay order for the signed-in agent. The price always comes from the plans table,
// never from the browser. Called by the billing website (not by the phone app).
import { admin, cors, json, userFrom } from '../_shared/util.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req);
    if (!user) return json({ error: 'Please sign in again.' }, 401);
    const { plan } = await req.json();
    const db = admin();
    const { data: p } = await db.from('plans').select('code,label,price_inr,months').eq('code', plan).maybeSingle();
    if (!p || !p.months || !(p.price_inr > 0)) return json({ error: 'That plan is not available.' }, 400);
    const { data: agent } = await db.from('agents').select('name,email,mobile').eq('id', user.id).maybeSingle();
    if (!agent) return json({ error: 'Account not found.' }, 404);

    const keyId = Deno.env.get('RAZORPAY_KEY_ID')!, secret = Deno.env.get('RAZORPAY_KEY_SECRET')!;
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${keyId}:${secret}`) },
      body: JSON.stringify({
        amount: Math.round(Number(p.price_inr) * 100), currency: 'INR',
        receipt: `pd_${Date.now()}`, notes: { agent_id: user.id, plan: p.code }
      })
    });
    const order = await r.json();
    if (!r.ok) { console.error('razorpay order failed', order); return json({ error: 'Could not start the payment. Please try again.' }, 502); }

    const { error } = await db.from('payments').insert({ agent_id: user.id, plan_code: p.code, amount_inr: p.price_inr, razorpay_order_id: order.id });
    if (error) throw error;
    return json({ key: keyId, order_id: order.id, amount: order.amount, currency: 'INR', plan_name: p.label,
      prefill: { name: agent.name || '', email: agent.email || user.email || '', contact: agent.mobile || '' } });
  } catch (e) {
    console.error(e); return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
});
