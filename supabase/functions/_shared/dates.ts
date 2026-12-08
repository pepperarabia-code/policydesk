// Dates and the premium schedule for the edge functions — the same rules as the app
// (apps/mobile/src/lib/domain.ts). No imports, so tests/parity.test.ts can load it in Node.

export const monthIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 7);
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

const MODE_MONTHS: Record<string, number> = { Yearly: 12, 'Half-Yearly': 6, Quarterly: 3, Monthly: 1, Single: 0 };
const pad = (n: number) => String(n).padStart(2, '0');
export function addMonths(s: string, n: number) {
  const [y, m, d] = s.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, 1)); dt.setUTCMonth(dt.getUTCMonth() + n);
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-04-15 → "15 Apr 2026", the same as fmtD in the app. */
export const fmtD = (s: string) => { const [y, m, d] = s.split('-'); return `${d} ${MON[+m - 1]} ${y}`; };
export function addDays(s: string, n: number) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
/** Premium due dates for a policies row (database column names). */
export function schedule(p: any): string[] {
  const m = MODE_MONTHS[p.mode] ?? 12; if (!p.start_date) return [];
  if (!m) return [p.start_date];
  const years = p.cat === 'life' ? (Number(p.extra?.ppt) || Number(p.extra?.term) || 1) : 1;
  const n = Math.max(1, Math.round(years * 12 / m));
  return Array.from({ length: n }, (_, i) => addMonths(p.start_date, i * m));
}
export function nextDue(p: any) { const paid = new Set(p.paid || []); return schedule(p).find((d) => !paid.has(d)) || null; }
