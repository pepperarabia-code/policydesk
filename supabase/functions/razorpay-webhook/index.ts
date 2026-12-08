// Razorpay webhook (events: payment.captured, order.paid). Backup path that activates the plan even if
// the agent closed the browser before verify-payment ran. Verified with the webhook secret.
import { admin, hmacHex, safeEqual } from '../_shared/util.ts';

Deno.serve(async (req) => {
  const raw = await req.text();
  const sig = req.headers.get('x-razorpay-signature') || '';
  const expected = await hmacHex(Deno.env.get('RAZORPAY_WEBHOOK_SECRET')!, raw);
  if (!safeEqual(expected, sig)) return new Response('bad signature', { status: 400 });

  const evt = JSON.parse(raw);
  const payment = evt?.payload?.payment?.entity;
  const orderId = payment?.order_id || evt?.payload?.order?.entity?.id;
  const ok = evt.event === 'payment.captured' || evt.event === 'order.paid';
  if (!ok || !orderId || !payment?.id) return new Response('ignored', { status: 200 });

  const db = admin();
  const { data: row } = await db.from('payments').select('amount_inr').eq('razorpay_order_id', orderId).maybeSingle();
  if (!row) return new Response('unknown order', { status: 200 });
  if (Math.round(Number(row.amount_inr) * 100) !== Number(payment.amount)) {
    console.error('amount mismatch', orderId); return new Response('amount mismatch', { status: 200 });
  }
  const { error } = await db.rpc('activate_payment', { order_id: orderId, payment_id: payment.id });
  if (error) { console.error(error); return new Response('retry', { status: 500 }); }
  return new Response('ok', { status: 200 });
});
