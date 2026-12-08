// AI scan: upload the file to the agent's private folder, ask the scan-policy function to read it.
// The function deletes the uploaded file once it has read it.
import { Alert } from 'react-native';
import { askSource, MAX_MB, pickFile, readBytes } from './docs';
import { CATS, Cat, digits, insurerList, mapMode, num, PTYPES, STATES } from './domain';
import { isNetworkError } from './store';
import { supabase } from './supabase';

export async function pickAndScan(st: any, cat: Cat, kind: 'policy' | 'rc', setBusy: (b: boolean) => void) {
  const lim = st.plan?.scans_per_month ?? 0;
  if (!st.active) { Alert.alert('Account inactive', 'AI scans are paused for this account.'); return null; }
  if ((st.usage?.scans || 0) >= lim) { Alert.alert('Scan limit reached', `You have used all ${lim} AI scans this month.`); return null; }
  const how = await askSource('Scan a document', 'Take a photo or choose a PDF / image'); if (!how) return null;
  const f = await pickFile(how, 0.7); if (!f) return null;
  setBusy(true);
  try {
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${st.uid}/scans/${Date.now()}.${ext}`;
    const body = await readBytes(f.uri);
    if (body.byteLength > MAX_MB * 1024 * 1024) throw new Error(`The file is larger than ${MAX_MB} MB. Take a photo of the first page instead.`);
    const up = await supabase.storage.from('docs').upload(path, body, { contentType: f.mime });
    if (up.error) throw new Error(isNetworkError(up.error) ? 'AI scan needs an internet connection.' : up.error.message);
    const { data, error } = await supabase.functions.invoke('scan-policy', { body: { cat, kind, path } });
    if (error) { let msg = error.message; try { msg = (await (error as any).context.json()).error || msg; } catch {} throw new Error(msg); }
    st.setUsage({ scans: (st.usage?.scans || 0) + 1 });
    return data?.result || {};
  } catch (e: any) {
    Alert.alert('Scan did not finish', e?.message || 'Try a clearer photo or the original PDF.'); return null;
  } finally { setBusy(false); }
}

const clean = (v: any) => (v === null || v === undefined || v === '' || v === 'null' ? null : v);
export function scanToPrefill(st: any, cat: Cat, r: any) {
  const pre: any = {}, keys: string[] = [];
  const put = (k: string, v: any) => { v = clean(v); if (v == null) return; pre[k] = typeof v === 'string' ? v.trim() : v; keys.push(k); };
  const P = r.policy || {};
  ['holder', 'policyNo', 'plan', 'bookingDate', 'start', 'end', 'term', 'ppt', 'net', 'gstPct', 'sumAssured', 'maturity', 'nominee', 'nomineeRel'].forEach((k) => put(k, P[k]));
  if (P.ptype && PTYPES.includes(P.ptype)) put('ptype', P.ptype);
  if (clean(P.insurer)) { const n = String(P.insurer).toLowerCase(); const list = insurerList(cat, st.profile?.insurers || []); put('insurer', list.find((x) => n.includes(x.toLowerCase().split(' ')[0])) || P.insurer); }
  put('mode', mapMode(P.mode));
  if (pre.net == null && clean(P.total) != null) { const g = num(pre.gstPct ?? CATS[cat].gst); pre.net = Math.round(num(P.total) / (1 + g / 100)); keys.push('net'); }
  const sub = r[cat] || {}; if (Object.values(sub).some((v) => clean(v) != null)) { pre[cat] = {}; for (const [k, v] of Object.entries(sub)) if (clean(v) != null) { pre[cat][k] = k === 'vehicleNo' ? String(v).toUpperCase() : k === 'ncb' ? String(num(v)) : v; keys.push(cat + '.' + k); } }
  const Cu = r.customer || {}; const cname = clean(Cu.name) || pre.holder;
  let found = clean(Cu.mobile) ? st.customers.find((c: any) => digits(c.mobile).slice(-10) === digits(Cu.mobile).slice(-10)) : null;
  if (!found && cname) found = st.customers.find((c: any) => c.name.toLowerCase() === String(cname).toLowerCase());
  let newCustomer: any = null;
  if (found) { pre.customerId = found.id; if (!pre.holder) pre.holder = found.name; }
  else if (cname) newCustomer = { name: cname, mobile: digits(Cu.mobile).slice(-10), email: clean(Cu.email) || '', dob: clean(Cu.dob) || '', street: clean(Cu.address) || '', city: clean(Cu.city) || '', state: STATES.find((x) => x.toLowerCase() === String(Cu.state || '').toLowerCase()) || '', pincode: clean(Cu.pincode) || '' };
  if (!pre.holder && cname) { pre.holder = cname; keys.push('holder'); }
  return { pre, keys, newCustomer };
}
