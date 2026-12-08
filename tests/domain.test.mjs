// Business rules of the app (apps/mobile/src/lib/domain.ts). Run: npm test (from the policydesk folder).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays, addMonths, anyDate, commissionOf, computeTotals, dueItems, fmtD, guessCat, inr, lifeStatus,
  alertPlan, mapMode, nextDue, outstanding, polStatus, schedule, templateText, today, upcomingDate, waLink
} from '../apps/mobile/src/lib/domain.ts';

const T = today();
const day = (n) => addDays(T, n);

test('addMonths keeps the day, or uses the last day of a shorter month', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
  assert.equal(addMonths('2026-03-15', -12), '2025-03-15');
  assert.equal(addMonths('2026-08-31', 3), '2026-11-30');
  assert.equal(addMonths('not a date', 1), '');
});

test('schedule: one due date per payment period', () => {
  assert.deepEqual(schedule({ cat: 'motor', mode: 'Yearly', start: '2026-04-10' }), ['2026-04-10']);
  assert.deepEqual(schedule({ cat: 'life', mode: 'Single', start: '2026-04-10', ppt: 10 }), ['2026-04-10']);
  assert.deepEqual(schedule({ cat: 'life', mode: 'Quarterly', start: '2026-01-31', ppt: 1 }), ['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31']);
  assert.equal(schedule({ cat: 'life', mode: 'Monthly', start: '2026-01-01', ppt: 2 }).length, 24);
  assert.equal(schedule({ cat: 'life', mode: 'Half-Yearly', start: '2026-01-01', term: 3 }).length, 6, 'falls back to term when ppt is empty');
  assert.deepEqual(schedule({ cat: 'motor', mode: 'Yearly' }), []);
});

test('nextDue skips paid dates', () => {
  const p = { cat: 'life', mode: 'Yearly', start: '2024-05-01', ppt: 3, paid: ['2024-05-01', '2025-05-01'] };
  assert.equal(nextDue(p), '2026-05-01');
  assert.equal(nextDue({ ...p, paid: [...p.paid, '2026-05-01'] }), null);
});

test('polStatus for general policies', () => {
  const base = { cat: 'motor', mode: 'Yearly', start: day(-300) };
  assert.equal(polStatus({ ...base, end: day(-1) }), 'Expired');
  assert.equal(polStatus({ ...base, end: day(10) }), 'Renewal due');
  assert.equal(polStatus({ ...base, end: day(100) }), 'Active');
  assert.equal(polStatus({ ...base, end: day(-1), renewedTo: 'x' }), 'Renewed');
});

test('lifeStatus: matured, lapsed, upcoming maturity, live and manual status', () => {
  const live = { cat: 'life', mode: 'Yearly', start: day(-10), ppt: 10, paid: [day(-10)], maturity: addMonths(T, 120) };
  assert.equal(lifeStatus(live), 'Live');
  assert.equal(lifeStatus({ ...live, maturity: day(-1) }), 'Matured');
  assert.equal(lifeStatus({ ...live, maturity: day(60) }), 'Upcoming Matured');
  assert.equal(lifeStatus({ ...live, start: day(-45), paid: [] }), 'Lapsed', 'premium 45 days overdue');
  assert.equal(lifeStatus({ ...live, statusOverride: 'Paid-up' }), 'Paid-up');
  assert.equal(lifeStatus({ ...live, statusOverride: 'Auto' }), 'Live');
});

test('dueItems: premiums and renewals inside the window, oldest first', () => {
  const prem = { id: 'a', cat: 'life', mode: 'Yearly', start: day(10), ppt: 5, total: 5000, maturity: addMonths(T, 120) };
  const renew = { id: 'b', cat: 'motor', mode: 'Yearly', start: day(-360), end: day(5), paid: [day(-360)], total: 12000 };
  const far = { id: 'c', cat: 'motor', mode: 'Yearly', start: day(-200), end: day(165), paid: [day(-200)], total: 9000 };
  const renewed = { ...renew, id: 'd', renewedTo: 'b2' };
  const items = dueItems([prem, renew, far, renewed], 30);
  assert.deepEqual(items.map((x) => [x.p.id, x.kind]), [['b', 'Renewal'], ['a', 'Premium']]);
  assert.equal(items[0].amount, 12000);
});

test('outstanding lists unpaid past premiums', () => {
  const p = { cat: 'life', mode: 'Half-Yearly', start: addMonths(T, -12), ppt: 5, paid: [addMonths(T, -12)], total: 2000 };
  const out = outstanding([p]);
  assert.deepEqual(out.map((x) => x.date), [addMonths(T, -6), T]);
});

test('computeTotals adds riders before GST and rounds to paise', () => {
  assert.deepEqual(computeTotals({ net: 1000, gstPct: 18, riders: [{ premium: 100 }] }), { net: 1000, riders: 100, base: 1100, gstAmt: 198, total: 1298 });
  assert.equal(computeTotals({ net: '₹ 999.99', gstPct: 18 }).total, 1179.99);
  assert.equal(computeTotals({ net: 5000, gstPct: 0 }).total, 5000);
});

test('commissionOf splits with a sub-agent', () => {
  assert.deepEqual(commissionOf({ net: 10000, commPct: 15, subAgentId: 's1', subShare: 40 }), { comm: 1500, sub: 600, own: 900 });
  assert.deepEqual(commissionOf({ net: 10000, commPct: 15, subAgentId: 'self', subShare: 40 }), { comm: 1500, sub: 0, own: 1500 });
});

test('anyDate reads the date formats found in Excel and CSV files', () => {
  assert.equal(anyDate('15/04/2026'), '2026-04-15');
  assert.equal(anyDate('5-4-26'), '2026-04-05');
  assert.equal(anyDate('2026-04-15'), '2026-04-15');
  assert.equal(anyDate('2026/4/5 10:30'), '2026-04-05');
  assert.equal(anyDate('15-Apr-2026'), '2026-04-15');
  assert.equal(anyDate('15 April 26'), '2026-04-15');
  assert.equal(anyDate(45292), '2024-01-01', 'Excel serial number');
  assert.equal(anyDate('45292'), '2024-01-01');
  assert.equal(anyDate(''), '');
  assert.equal(anyDate('soon'), '');
});

test('mapMode understands payment-mode words', () => {
  assert.equal(mapMode('Annual'), 'Yearly');
  assert.equal(mapMode('YEARLY'), 'Yearly');
  assert.equal(mapMode('Half-Yearly'), 'Half-Yearly');
  assert.equal(mapMode('half yearly'), 'Half-Yearly');
  assert.equal(mapMode('Semi-annual'), 'Half-Yearly');
  assert.equal(mapMode('Quarterly'), 'Quarterly');
  assert.equal(mapMode('monthly (ECS)'), 'Monthly');
  assert.equal(mapMode('Single premium'), 'Single');
  assert.equal(mapMode('one time'), 'Single');
  assert.equal(mapMode('weekly'), null);
  assert.equal(mapMode(''), null);
});

test('guessCat picks the insurance type from a product name', () => {
  assert.equal(guessCat('LIC Jeevan Anand', 'motor'), 'life');
  assert.equal(guessCat('Family Floater Mediclaim', 'motor'), 'health');
  assert.equal(guessCat('Private Car Package', 'life'), 'motor');
  assert.equal(guessCat('Workmen Compensation', 'life'), 'wc');
  assert.equal(guessCat('Fire & Burglary', 'life'), 'sme');
  assert.equal(guessCat('', 'health'), 'health');
});

test('templateText matches the WhatsApp template the server fills', () => {
  const msg = templateText({ p: { cat: 'motor', policyNo: 'OG-1' }, date: '2026-04-15', amount: 12450 }, { name: 'Anita' }, { name: 'Ravi', mobile: '9876543210' });
  assert.equal(msg, `Dear Anita, your Motor policy OG-1 is due on 15 Apr 2026. Amount: ${inr(12450)}. Please pay on time to stay covered. — Ravi (9876543210)`);
});

test('small helpers', () => {
  assert.equal(fmtD('2026-04-05'), '05 Apr 2026');
  assert.equal(fmtD(''), '—');
  assert.equal(waLink('98765 43210', 'Hi there'), 'https://wa.me/919876543210?text=Hi%20there');
  assert.match(upcomingDate('01-01'), /^\d{4}-01-01$/);
  assert.ok(upcomingDate('01-01') >= T);
});

test('alertPlan: a 9 am alert on each day something is due, naming the customers', () => {
  const names = { c1: 'Anita Sharma', c2: 'Rahul Verma', c3: 'Priya Nair' };
  const nameOf = (id) => names[id] || '';
  const motor = (id, end) => ({ customerId: id, cat: 'motor', mode: 'Yearly', start: addDays(end, -364), end, paid: [addDays(end, -364)], total: 12449 });
  const pols = [motor('c1', day(2)), motor('c2', day(2)), motor('c3', day(5)), motor('c1', day(40))];
  const plan = alertPlan(pols, nameOf);
  assert.deepEqual(plan.map((a) => a.date), [day(2), day(5), day(7)]); // days with nothing due get no alert; day 7 asks to open the app
  assert.equal(plan[0].title, '2 premiums and renewals due today');
  assert.match(plan[0].body, /Anita Sharma · Motor renewal ₹12,449/);
  assert.match(plan[0].body, /1 more due in the next 7 days/);
  assert.equal(plan[1].title, 'Due today: Priya Nair');
  assert.match(plan[2].body, /Open the app/);
  assert.deepEqual(alertPlan([], nameOf), []); // no records, no alerts
  const many = [1, 2, 3, 4, 5].map((i) => ({ ...motor('c' + i, day(1)), holder: 'Holder ' + i }));
  assert.match(alertPlan(many, () => '')[0].body, /Holder 1[\s\S]*and 2 more/);
  assert.ok(!alertPlan([motor('c1', day(-3))], nameOf).some((a) => a.date < T), 'nothing is scheduled in the past');
});
