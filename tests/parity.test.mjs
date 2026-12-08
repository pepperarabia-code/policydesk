// The app and the reminder function must agree on due dates, or reminders go out on the wrong day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as app from '../apps/mobile/src/lib/domain.ts';
import * as server from '../supabase/functions/_shared/dates.ts';

// app records use camelCase fields; database rows (what the function reads) use column names + extra
const row = (p) => ({ cat: p.cat, mode: p.mode, start_date: p.start, paid: p.paid || [], extra: { ppt: p.ppt, term: p.term } });

const cases = [];
for (const mode of app.MODES) for (const start of ['2026-01-31', '2026-02-28', '2024-02-29', '2026-08-31', '2026-12-15']) {
  cases.push({ cat: 'life', mode, start, ppt: 3 });
  cases.push({ cat: 'life', mode, start, term: 2 });
  cases.push({ cat: 'motor', mode, start });
}

test('premium schedule is the same in the app and in send-reminders', () => {
  for (const p of cases) assert.deepEqual(server.schedule(row(p)), app.schedule(p), JSON.stringify(p));
});

test('next due date is the same', () => {
  for (const p of cases) {
    const s = app.schedule(p); const paid = s.slice(0, Math.floor(s.length / 2));
    assert.equal(server.nextDue(row({ ...p, paid })), app.nextDue({ ...p, paid }), JSON.stringify(p));
  }
});

test('dates are written the same way', () => {
  for (const d of ['2026-01-05', '2026-12-31', '2027-07-15']) {
    assert.equal(server.fmtD(d), app.fmtD(d));
    assert.equal(server.addDays(d, 7), app.addDays(d, 7));
    assert.equal(server.addMonths(d, 1), app.addMonths(d, 1));
  }
});
