// Business rules shared by every screen (ported from the approved prototype)
export const pad = (n: number | string) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parseD = (s?: string | null) => { if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtD = (s?: string | null) => { const d = parseD(s); return d ? `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}` : '—'; };
export const fmtDS = (s?: string | null) => { const d = parseD(s); return d ? `${pad(d.getDate())} ${MON[d.getMonth()]}` : '—'; };
export const addDays = (s: string, n: number) => { const d = parseD(s); if (!d) return ''; d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s: string, n: number) => { const d = parseD(s); if (!d) return ''; const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
export const daysTo = (s?: string | null) => { const d = parseD(s); if (!d) return null; return Math.round((d.getTime() - parseD(today())!.getTime()) / 864e5); };
export const num = (v: any) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
export const inr = (n: any) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
export const digits = (s: any) => String(s || '').replace(/\D/g, '');
export const initials = (n?: string) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
export const dueLabel = (n: number | null) => n == null ? '' : n < 0 ? `Overdue by ${-n} day${n === -1 ? '' : 's'}` : n === 0 ? 'Due today' : `Due in ${n} day${n === 1 ? '' : 's'}`;
export const waLink = (mobile: string, text: string) => { let m = digits(mobile); if (m.length === 10) m = '91' + m; return `https://wa.me/${m}?text=${encodeURIComponent(text)}`; };
export const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });

export type Cat = 'life' | 'health' | 'motor' | 'wc' | 'sme';
export const CATS: Record<Cat, { name: string; short: string; sub: string; icon: string; color: string; gst: number }> = {
  life: { name: 'Life Insurance', short: 'Life', sub: 'Term, Endowment, ULIP & Annuity', icon: 'heart-outline', color: '#B42318', gst: 0 },
  health: { name: 'Health Insurance', short: 'Health', sub: 'Individual, Mediclaim & Family Floater', icon: 'medkit-outline', color: '#0E6B4F', gst: 0 },
  motor: { name: 'Motor Insurance', short: 'Motor', sub: 'Private Car, Two Wheeler & Commercial', icon: 'car-outline', color: '#B45309', gst: 18 },
  wc: { name: 'WC Insurance', short: 'WC', sub: 'Workmen Compensation & Liability', icon: 'briefcase-outline', color: '#6D28D9', gst: 18 },
  sme: { name: 'SME Insurance', short: 'SME', sub: 'Fire, Burglary, Marine & Package', icon: 'shield-outline', color: '#1D4ED8', gst: 18 }
};
export const CAT_KEYS = Object.keys(CATS) as Cat[];
export const MODES = ['Yearly', 'Half-Yearly', 'Quarterly', 'Monthly', 'Single'];
const MODE_MONTHS: Record<string, number> = { Yearly: 12, 'Half-Yearly': 6, Quarterly: 3, Monthly: 1, Single: 0 };
export const PTYPES = ['Term', 'Endowment', 'ULIP', 'Money back', 'Savings', 'Pension / Annuity', 'Child plan', 'Whole life'];
export const INSURERS = {
  life: ['LIC of India', 'HDFC Life', 'ICICI Prudential Life', 'SBI Life', 'Tata AIA Life', 'Axis Max Life'],
  general: ['New India Assurance', 'United India Insurance', 'The Oriental Insurance', 'National Insurance', 'ICICI Lombard', 'HDFC ERGO', 'Tata AIG', 'SBI General', 'Go Digit', 'Reliance General'],
  health: ['Star Health', 'Care Health', 'Niva Bupa', 'Aditya Birla Health', 'ManipalCigna']
};
export const insurerList = (cat: Cat, extra: string[] = []) => {
  const base = cat === 'life' ? INSURERS.life : cat === 'health' ? [...INSURERS.health, ...INSURERS.general] : INSURERS.general;
  return [...base, ...extra.filter((x) => !base.includes(x))];
};
export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const LEAD_STATUS = ['New', 'Not-connected', 'Waiting for quotation', 'Follow-up', 'Converted', 'Lost'];
export const LEAD_TONE: Record<string, string> = { New: 'blue', 'Not-connected': 'grey', 'Waiting for quotation': 'amber', 'Follow-up': 'violet', Converted: 'green', Lost: 'red' };
export const CLAIM_STATUS = ['Intimated', 'Documents pending', 'Under process', 'Approved', 'Settled', 'Rejected'];
export const ENDO_STATUS = ['Requested', 'Submitted to insurer', 'Approved', 'Rejected'];

export function schedule(p: any): string[] {
  const m = MODE_MONTHS[p.mode] ?? 12; if (!p.start) return [];
  if (!m) return [p.start];
  const years = p.cat === 'life' ? (num(p.ppt) || num(p.term) || 1) : 1;
  const n = Math.max(1, Math.round((years * 12) / m));
  return Array.from({ length: n }, (_, i) => addMonths(p.start, i * m));
}
export const nextDue = (p: any) => { const ps = new Set(p.paid || []); return schedule(p).find((d) => !ps.has(d)) || null; };
export const unpaidPast = (p: any) => { const ps = new Set(p.paid || []); const t = today(); return schedule(p).filter((d) => !ps.has(d) && d <= t); };
export function lifeStatus(p: any) {
  if (p.statusOverride && p.statusOverride !== 'Auto') return p.statusOverride;
  const mat = p.maturity || p.end;
  if (mat && daysTo(mat)! < 0) return 'Matured';
  const nd = nextDue(p);
  if (nd && daysTo(nd)! < -30) return 'Lapsed';
  if (mat && daysTo(mat)! <= 90) return 'Upcoming Matured';
  return 'Live';
}
export function polStatus(p: any) {
  if (p.cat === 'life') return lifeStatus(p);
  if (p.renewedTo) return 'Renewed';
  if (p.end && daysTo(p.end)! < 0) return 'Expired';
  if (p.end && daysTo(p.end)! <= 30) return 'Renewal due';
  return 'Active';
}
export const STATUS_TONE: Record<string, string> = { Live: 'green', Active: 'green', Renewed: 'grey', Expired: 'red', 'Renewal due': 'amber', Lapsed: 'red', Matured: 'blue', 'Upcoming Matured': 'amber', Holiday: 'violet', 'Paid-up': 'grey', Surrendered: 'grey' };
export const isExpired = (p: any) => (p.cat !== 'life' && !p.renewedTo && p.end && daysTo(p.end)! < 0) || (p.cat === 'life' && lifeStatus(p) === 'Lapsed');
export function dueItems(policies: any[], windowDays = 30) {
  const out: any[] = [];
  for (const p of policies) {
    if (p.renewedTo) continue;
    const st = p.cat === 'life' ? lifeStatus(p) : '';
    if (['Matured', 'Paid-up', 'Surrendered', 'Holiday'].includes(st)) continue;
    const nd = nextDue(p);
    if (nd && daysTo(nd)! <= windowDays && daysTo(nd)! >= -120 && (nd !== p.start || !(p.paid || []).length)) out.push({ p, kind: 'Premium', date: nd, amount: num(p.total) });
    if (p.cat !== 'life' && p.end && daysTo(p.end)! <= windowDays && daysTo(p.end)! >= -90 && !out.some((x) => x.p === p)) out.push({ p, kind: 'Renewal', date: p.end, amount: num(p.total) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export function outstanding(policies: any[]) {
  const out: any[] = [];
  for (const p of policies) { if (p.renewedTo) continue; for (const d of unpaidPast(p)) out.push({ p, date: d, amount: num(p.total) }); }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export function computeTotals(o: any) {
  const net = num(o.net), gst = num(o.gstPct), riders = (o.riders || []).reduce((s: number, r: any) => s + num(r.premium), 0);
  const base = net + riders, gstAmt = Math.round(base * gst) / 100;
  return { net, riders, base, gstAmt, total: Math.round((base + gstAmt) * 100) / 100 };
}
export function commissionOf(p: any) { const c = (num(p.net) * num(p.commPct)) / 100; const share = p.subAgentId && p.subAgentId !== 'self' ? num(p.subShare) : 0; return { comm: c, sub: (c * share) / 100, own: c - (c * share) / 100 }; }
export const upcomingDate = (mmdd: string) => { const t = today(); const y = +t.slice(0, 4); let d = `${y}-${mmdd}`; if (d < t) d = `${y + 1}-${mmdd}`; return d; };
/**
 * The 9 am alerts this phone shows over the next `days` days (scheduled by src/lib/alerts.ts): one on each day
 * something is due, naming up to three customers, plus how many more are due in the 7 days after.
 * The last one, on day `days`, asks the agent to open the app so the next week is planned from fresh data.
 */
export function alertPlan(policies: any[], nameOf: (customerId: string) => string, days = 7, from = today()) {
  const items = dueItems(policies, days + 7).filter((x) => x.date >= from);
  const out: { date: string; title: string; body: string }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i), on = items.filter((x) => x.date === d);
    if (!on.length) continue;
    const later = items.filter((x) => x.date > d && x.date <= addDays(d, 7)).length;
    const line = (x: any) => `${nameOf(x.p.customerId) || x.p.holder || 'Customer'} · ${CATS[x.p.cat as Cat].short} ${x.kind === 'Renewal' ? 'renewal' : 'premium'} ${inr(x.amount)}`;
    const title = on.length === 1 ? `Due today: ${nameOf(on[0].p.customerId) || on[0].p.holder || 'a customer'}` : `${on.length} premiums and renewals due today`;
    const lines = on.slice(0, 3).map(line);
    if (on.length > 3) lines.push(`and ${on.length - 3} more`);
    if (later) lines.push(`${later} more due in the next 7 days`);
    out.push({ date: d, title, body: lines.join('\n') });
  }
  if (policies.length) out.push({ date: addDays(from, days), title: 'PolicyDesk', body: "Open the app to see this week's premiums and renewals." });
  return out;
}

export function reminderText(item: any, customer: any, profile: any) {
  return `Dear ${customer?.name || 'Customer'}, your ${CATS[item.p.cat as Cat].short} policy ${item.p.policyNo || ''} (${item.p.insurer || ''}) ${item.kind === 'Renewal' ? 'is due for renewal' : 'has a premium due'} on ${fmtD(item.date)}. Amount: ${inr(item.amount)}. Please pay on time to stay covered. — ${profile?.name || ''}${profile?.agency ? ', ' + profile.agency : ''} ${profile?.mobile ? '(' + profile.mobile + ')' : ''}`;
}
/** The automatic reminder as the customer receives it: the approved WhatsApp template "policy_reminder"
 *  (wording in README) with its 5 variables filled the same way supabase/functions/send-reminders fills them. */
export function templateText(item: any, customer: any, profile: any) {
  const p = item.p;
  const vars = [customer?.name || 'Customer', `${CATS[p.cat as Cat]?.short || ''} policy ${p.policyNo || ''}`.trim(), fmtD(item.date), inr(item.amount), `${profile?.name || ''}${profile?.mobile ? ' (' + profile.mobile + ')' : ''}`];
  return `Dear ${vars[0]}, your ${vars[1]} is due on ${vars[2]}. Amount: ${vars[3]}. Please pay on time to stay covered. — ${vars[4]}`;
}
// "half" first: "Half-Yearly" also contains "yearly"
export function mapMode(m: any) { if (!m) return null; const s = String(m).toLowerCase(); if (/half|semi/.test(s)) return 'Half-Yearly'; if (/quart/.test(s)) return 'Quarterly'; if (/month/.test(s)) return 'Monthly'; if (/single|one[\s-]?time/.test(s)) return 'Single'; if (/annual|yearly|year/.test(s)) return 'Yearly'; return null; }
const MONIDX: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export function anyDate(v: any) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(num(v)) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(m[2])}-${pad(m[1])}`; }
  if ((m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-,]+(\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; const mo = MONIDX[m[2].toLowerCase()]; if (mo) return `${y}-${pad(mo)}-${pad(m[1])}`; }
  return '';
}
export function guessCat(s: string, dflt: Cat): Cat { const t = String(s || '').toLowerCase(); if (/life|term|endow|ulip|lic|money/.test(t)) return 'life'; if (/health|medi|floater/.test(t)) return 'health'; if (/motor|car|bike|two|vehicle|auto|commercial/.test(t)) return 'motor'; if (/wc|workmen|compensation/.test(t)) return 'wc'; if (/fire|sme|burglar|marine|shop|package/.test(t)) return 'sme'; return dflt; }
