// Called by the billing website right after Razorpay checkout succeeds.
// Checks Razorpay's signature (HMAC of "order_id|payment_id" with the key secret), then extends the plan.
// The webhook does the same thing independently, so a closed browser tab never loses a payment.
import { admin, cors, hmacHex, json, safeEqual, userFrom } from '../_shared/util.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req);
    if (!user) return json({ error: 'Please sign in again.' }, 401);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return json({ error: 'Missing payment details.' }, 400);

    const expected = await hmacHex(Deno.env.get('RAZORPAY_KEY_SECRET')!, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!safeEqual(expected, String(razorpay_signature))) return json({ error: 'Payment could not be verified.' }, 400);

    const db = admin();
    const { data: pay } = await db.from('payments').select('agent_id').eq('razorpay_order_id', razorpay_order_id).maybeSingle();
    if (!pay || pay.agent_id !== user.id) return json({ error: 'Payment not found.' }, 404);

    const { data: expires, error } = await db.rpc('activate_payment', { order_id: razorpay_order_id, payment_id: razorpay_payment_id });
    if (error) throw error;
    return json({ ok: true, plan_expires_at: expires });
  } catch (e) {
    console.error(e); return json({ error: 'Something went wrong. If money was taken, your plan will update within a few minutes.' }, 500);
  }
});
