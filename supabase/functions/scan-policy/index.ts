// AI policy scan: reads an uploaded policy PDF/photo (or RC book) and returns the fields as JSON.
// The Anthropic key lives only here (secret ANTHROPIC_API_KEY), never in the app.
import { admin, cors, json, monthIST, userFrom } from '../_shared/util.ts';

const MODEL = Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5';
const POLICY_SCHEMA = `{"customer":{"name":null,"mobile":null,"email":null,"dob":null,"address":null,"city":null,"state":null,"pincode":null},
"policy":{"holder":null,"insurer":null,"policyNo":null,"plan":null,"ptype":null,"mode":null,"bookingDate":null,"start":null,"end":null,"term":null,"ppt":null,"net":null,"gstPct":null,"total":null,"sumAssured":null,"maturity":null,"nominee":null,"nomineeRel":null},
"motor":{"vehicleNo":null,"vtype":null,"make":null,"year":null,"fuel":null,"idv":null,"ncb":null,"od":null,"tp":null,"cover":null},
"health":{"floater":null,"members":null,"sumInsured":null},
"wc":{"employees":null,"wages":null,"occupation":null},
"sme":{"product":null,"sumInsured":null,"location":null}}`;
const RC_SCHEMA = `{"owner":null,"address":null,"vehicleNo":null,"make":null,"year":null,"fuel":null,"vtype":null}`;
const CAT_NAME: Record<string, string> = { life: 'life insurance', health: 'health insurance', motor: 'motor insurance', wc: 'workmen compensation insurance', sme: 'SME / fire / package insurance' };

function prompt(cat: string, kind: string) {
  if (kind === 'rc') return `This is an Indian vehicle Registration Certificate (RC). Reply with ONLY this JSON object, filling values you can read and leaving null otherwise:\n${RC_SCHEMA}\nvehicleNo like "MH 12 AB 4521"; make = maker and model; year as a number; vtype one of "Private Car","Two Wheeler","Commercial","Taxi","Tractor"; fuel one of "Petrol","Diesel","CNG","Electric","Hybrid".`;
  return `This is an Indian ${CAT_NAME[cat] || 'insurance'} policy document (schedule or certificate). Reply with ONLY this JSON object, filling values you can read and leaving null otherwise:\n${POLICY_SCHEMA}\nRules: dates as YYYY-MM-DD; money as plain numbers in rupees; net = premium before GST; total = premium including GST; gstPct a number; mode one of Yearly, Half-Yearly, Quarterly, Monthly, Single; term and ppt in years; mobile as 10 digits; ptype one of Term, Endowment, ULIP, Money back, Savings, Pension / Annuity, Child plan, Whole life; motor.vtype one of Private Car, Two Wheeler, Commercial, Taxi, Tractor; motor.cover one of Comprehensive, Third party only, Own damage only; motor.ncb a percent number; health.floater one of Individual, Family Floater, Senior Citizen, Group, Top-up; sme.product one of Fire, Burglary, Marine, Package, Shopkeeper, Office package, Engineering. Only fill the section that matches the document. Never guess values that are not printed.`;
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf); let s = ''; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req); if (!user) return json({ error: 'Please sign in again.' }, 401);
    const { cat = 'life', kind = 'policy', path } = await req.json();
    if (!path || !String(path).startsWith(user.id + '/')) return json({ error: 'Bad file path.' }, 400);
    const db = admin();

    const { data: agent } = await db.from('agents').select('plan, plan_expires_at, status').eq('id', user.id).single();
    if (!agent || agent.status !== 'active' || new Date(agent.plan_expires_at) < new Date()) return json({ error: 'Your plan has ended. Renew to keep scanning.' }, 402);
    const { data: plan } = await db.from('plans').select('scans_per_month').eq('code', agent.plan).single();
    const { data: use } = await db.from('usage').select('scans').eq('agent_id', user.id).eq('month', monthIST()).maybeSingle();
    if ((use?.scans || 0) >= (plan?.scans_per_month || 0)) return json({ error: `You have used all ${plan?.scans_per_month || 0} AI scans this month.` }, 429);

    const { data: file, error: dlErr } = await db.storage.from('docs').download(path);
    if (dlErr || !file) return json({ error: 'Could not read the uploaded file.' }, 400);
    const buf = await file.arrayBuffer();
    if (buf.byteLength > 20 * 1024 * 1024) return json({ error: 'File is larger than 20 MB.' }, 413);
    const isPdf = /\.pdf$/i.test(path) || file.type === 'application/pdf';
    const media = isPdf ? 'application/pdf' : (file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg');
    const doc = isPdf
      ? { type: 'document', source: { type: 'base64', media_type: media, data: toBase64(buf) } }
      : { type: 'image', source: { type: 'base64', media_type: media, data: toBase64(buf) } };

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, messages: [{ role: 'user', content: [doc, { type: 'text', text: prompt(cat, kind) }] }] })
    });
    if (!r.ok) { console.error('anthropic', r.status, await r.text()); return json({ error: 'AI service is busy. Please try again.' }, 502); }
    const out = await r.json();
    const text: string = (out.content || []).map((c: any) => c.text || '').join('');
    const match = text.match(/\{[\s\S]*\}/);
    let result = {};
    try { result = match ? JSON.parse(match[0]) : {}; } catch { result = {}; }

    await db.rpc('bump_usage', { uid: user.id, kind: 'scans', n: 1 });
    await db.storage.from('docs').remove([path]); // scans are not kept
    return json({ result });
  } catch (e) {
    console.error(e);
    return json({ error: 'Scan failed. Try a clearer photo or the original PDF.' }, 500);
  }
});
