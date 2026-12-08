import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import * as XLSX from 'xlsx';
import { readBytes, readText } from '../src/lib/docs';
import { addDays, addMonths, anyDate, Cat, CATS, CAT_KEYS, computeTotals, daysTo, digits, guessCat, mapMode, num, schedule, today, uuid } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, New, Note, Screen, Select, T } from '../src/ui/kit';

const FIELDS: [string, string, RegExp][] = [['name', 'Customer name', /name|customer|client|insured|holder/i], ['mobile', 'Mobile', /mobile|phone|contact|cell/i], ['email', 'Email', /mail/i], ['dob', 'Date of birth', /dob|birth/i], ['city', 'City', /city|town|place/i],
  ['policyNo', 'Policy number', /polic.*(no|num)|^policy$/i], ['cat', 'Insurance type', /type|line|category|product|lob/i], ['insurer', 'Insurance company', /insurer|company/i], ['plan', 'Plan name', /plan|scheme/i],
  ['start', 'Start date', /start|from|issue|commence|risk/i], ['end', 'End / expiry date', /end|expiry|expire|to date|renewal|due/i], ['net', 'Net premium', /net/i], ['total', 'Total premium', /total|gross|premium/i], ['sumAssured', 'Sum assured / insured', /sum|cover|idv/i], ['vehicleNo', 'Vehicle number', /vehicle|reg/i], ['mode', 'Payment mode', /mode|frequency/i]];
function parseCSV(text: string) {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export default function Import() {
  const st = useStore(); const [rows, setRows] = useState<any[][] | null>(null); const [map, setMap] = useState<any>({}); const [file, setFile] = useState(''); const [dcat, setDcat] = useState<Cat>('motor'); const [busy, setBusy] = useState(''); 
  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '*/*'], copyToCacheDirectory: true }); if (r.canceled) return;
    const a = r.assets[0]; let data: any[][];
    try {
      if (/\.xlsx?$/i.test(a.name)) { const wb = XLSX.read(await readBytes(a.uri), { type: 'array' }); data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }) as any[][]; }
      else data = parseCSV((await readText(a.uri)).replace(/^﻿/, ''));
    } catch (e: any) { Alert.alert('Could not read this file', e?.message || ''); return; }
    data = data.filter((r) => r.some((c) => String(c).trim())); if (data.length < 2) { Alert.alert('No data rows found'); return; }
    const headers = data[0].map((h) => String(h).trim()); const m: any = {}; const used = new Set<number>();
    for (const [k, , re] of FIELDS) { const i = headers.findIndex((h, j) => !used.has(j) && re.test(h)); m[k] = i >= 0 ? String(i) : ''; if (i >= 0) used.add(i); }
    setRows(data); setMap(m); setFile(a.name);
  };
  const run = async () => {
    if (!rows) return; const data = rows.slice(1); let skip = 0;
    setBusy('Checking rows…'); await new Promise((r) => setTimeout(r, 0)); // let the label paint
    const g = (r: any[], k: string) => (map[k] !== '' && map[k] != null ? String(r[+map[k]] ?? '').trim() : '');
    const raw = (r: any[], k: string) => (map[k] !== '' && map[k] != null ? r[+map[k]] : '');
    // look-ups for merging: existing customers by mobile and by name, policy numbers already saved
    const byMob = new Map<string, any>(), byName = new Map<string, any>();
    const index = (c: any) => { const m = digits(c.mobile).slice(-10); if (m) byMob.set(m, c); if (!byName.has(c.name.toLowerCase())) byName.set(c.name.toLowerCase(), c); };
    st.customers.forEach(index);
    const pnos = new Set(st.policies.map((p: any) => p.policyNo).filter(Boolean));
    const newCusts: any[] = [], newPols: any[] = [];
    for (let i = 0; i < data.length; i++) {
      const r = data[i]; const name = g(r, 'name'); if (!name) { skip++; continue; }
      const mob = digits(g(r, 'mobile')).slice(-10);
      let c = mob ? byMob.get(mob) : byName.get(name.toLowerCase());
      if (!c) { c = { id: uuid(), type: /pvt|ltd|llp|traders|industries|enterprises|corporation|company/i.test(name) ? 'corp' : 'ind', name, mobile: mob, email: g(r, 'email'), dob: anyDate(raw(r, 'dob')), city: g(r, 'city'), subAgentId: 'self', kyc: [], source: 'Import' }; newCusts.push(c); index(c); }
      const pno = g(r, 'policyNo'), start = anyDate(raw(r, 'start')), end = anyDate(raw(r, 'end'));
      if ((pno || start || end) && !(pno && pnos.has(pno))) {
        const cat = guessCat(g(r, 'cat') + ' ' + g(r, 'plan'), dcat); const gst = CATS[cat].gst;
        const s0 = start || (end ? addDays(addMonths(end, -12), 1) : today()); const tot = num(g(r, 'total')); const net = num(g(r, 'net')) || (tot ? Math.round(tot / (1 + gst / 100)) : 0);
        const p: any = { id: uuid(), cat, customerId: c.id, holder: name, subAgentId: 'self', insurer: g(r, 'insurer'), policyNo: pno, plan: g(r, 'plan'), mode: mapMode(g(r, 'mode')) || 'Yearly', start: s0, end: end || addDays(addMonths(s0, 12), -1), bookingDate: s0, net, gstPct: gst, commPct: 0, subShare: 0, riders: [], source: 'Import' };
        if (cat === 'life') { const y = Math.max(1, Math.round((daysTo(p.end)! - daysTo(p.start)!) / 365)); p.term = y; p.ppt = y; p.sumAssured = num(g(r, 'sumAssured')) || ''; }
        if (cat === 'motor') p.motor = { vehicleNo: g(r, 'vehicleNo').toUpperCase(), idv: num(g(r, 'sumAssured')) || '' };
        if (cat === 'health' || cat === 'sme') p[cat] = { sumInsured: num(g(r, 'sumAssured')) || '' };
        p.total = computeTotals(p).total; p.commission = 0; p.paid = schedule(p).filter((d) => d <= today());
        newPols.push(p); if (pno) pnos.add(pno);
      } else if (pno) skip++;
    }
    // customers first (policies point at them), each list sent in batches of 200
    if (newCusts.length) { setBusy(`Saving ${newCusts.length} customers…`); if (!(await st.saveMany('customers', newCusts))) { setBusy(''); return; } }
    if (newPols.length) { setBusy(`Saving ${newPols.length} policies…`); if (!(await st.saveMany('policies', newPols))) { setBusy(''); Alert.alert('Policies not imported', `${newCusts.length} customers were saved. Fix the file and import again — customers already saved are matched, not repeated.`); return; } }
    setBusy(''); setRows(null);
    Alert.alert('Import done', `${newCusts.length} new customers, ${newPols.length} policies, ${skip} rows skipped (no name or a policy number already saved). Commission % is 0 for imported policies — edit a policy to set it.`, [{ text: 'OK', onPress: () => router.replace('/') }]);
  };
  const opts = rows ? [['', '— not in file —'], ...rows[0].map((h: any, i: number) => [String(i), String(h) || 'Column ' + (i + 1)])] : [];
  return (
    <Screen title="Import from Excel" sub={file || 'Clients and policies'} footer={rows ? <Btn v="pri" style={{ flex: 1 }} icon="cloud-upload-outline" title={busy || `Import ${rows.length - 1} rows`} disabled={!!busy || !map.name} onPress={run} /> : null}>
      <Card style={{ backgroundColor: C.ambT, borderColor: C.amb, gap: 6 }}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T b>Bring your book in minutes</T><New /></View><T sm mut>Upload an Excel (.xlsx) or CSV file from any app or your own register. We match the columns and skip duplicates.</T></Card>
      {!rows ? <>
        <Btn v="pri" icon="document-outline" title="Choose Excel or CSV file" onPress={pick} />
        <Note>First row = column names. One row per policy. Customers with the same mobile number are merged. Dates like 15/04/2026, 2026-04-15 or 15-Apr-2026 work.</Note>
      </> : <>
        <Card style={{ gap: 10 }}><T b>Match your columns</T>{FIELDS.map(([k, lab]) => <Select key={k} label={lab} req={k === 'name'} value={map[k]} options={opts} onChange={(v: string) => setMap({ ...map, [k]: v })} />)}
          <Select label="Insurance type when the file doesn't say" value={dcat} options={CAT_KEYS.map((k) => [k, CATS[k].short])} onChange={setDcat} /></Card>
        <Card><T b>Preview</T><ScrollView horizontal><View>{rows.slice(1, 6).map((r, i) => <Text key={i} style={{ fontSize: 12, color: C.mut, paddingVertical: 4 }}>{['name', 'mobile', 'policyNo', 'start', 'end', 'total'].map((k) => (map[k] !== '' ? String(r[+map[k]] ?? '') : '—')).join('  |  ')}</Text>)}</View></ScrollView></Card>
        <Btn title="Choose a different file" onPress={() => setRows(null)} />
      </>}
    </Screen>
  );
}
