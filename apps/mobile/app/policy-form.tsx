import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { addDays, addMonths, Cat, CATS, commissionOf, computeTotals, inr, insurerList, MODES, num, PTYPES, schedule, today, uuid } from '../src/lib/domain';
import { pickAndScan, scanToPrefill } from '../src/lib/scan';
import { useStore } from '../src/lib/store';
import { Acc, Btn, C, Card, DateField, Field, Grid, New, Note, Pill, Screen, Select, toast } from '../src/ui/kit';
import { Busy } from '../src/ui/parts';

const blankRiders = () => [{ name: '', premium: '' }, { name: '', premium: '' }, { name: '', premium: '' }];
export default function PolicyForm() {
  const prm = useLocalSearchParams<{ cat: Cat; id?: string; cid?: string; renewOf?: string; draft?: string }>();
  const st = useStore(); const cat = (prm.cat || 'life') as Cat; const K = CATS[cat];
  const old = prm.id ? st.byId('policies', prm.id) : null;
  const src = prm.renewOf ? st.byId('policies', prm.renewOf) : null;
  const [ai, setAi] = useState<Set<string>>(new Set()); const [newCust, setNewCust] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<any>({});
  const [f, setF] = useState<any>(() => {
    let d: any;
    if (old) d = JSON.parse(JSON.stringify(old));
    else if (src) d = { ...JSON.parse(JSON.stringify(src)), id: '', policyNo: '', paid: [], start: addDays(src.end, 1), end: addDays(addMonths(addDays(src.end, 1), 12), -1), bookingDate: today(), renewedTo: '', prevPolicy: src.policyNo };
    else { const cu = prm.cid ? st.byId('customers', prm.cid) : null; d = { cat, mode: 'Yearly', subAgentId: cu?.subAgentId || 'self', customerId: cu?.id || '', holder: cu?.name || '', gstPct: K.gst, commPct: cat === 'life' ? 25 : cat === 'health' ? 15 : 12.5, bookingDate: today(), start: today(), end: addDays(addMonths(today(), 12), -1), term: 1, payReceived: 'Yes' }; }
    d.riders = [...(d.riders || []), ...blankRiders()].slice(0, 3); d[cat] = d[cat] || {};
    if (d.subShare == null) d.subShare = d.subAgentId && d.subAgentId !== 'self' ? st.byId('subAgents', d.subAgentId)?.share || 0 : 0;
    if (prm.draft) { const dr = st.takeDraft(); if (dr) { Object.assign(d, dr.pre, { [cat]: { ...d[cat], ...(dr.pre?.[cat] || {}) } }); setTimeout(() => { setAi(new Set(dr.keys)); if (dr.newCustomer && !dr.pre?.customerId) { setNewCust(dr.newCustomer); setF((x: any) => ({ ...x, customerId: '__new' })); } }); } }
    return d;
  });
  // coming back from "+ New client"
  useFocusEffect(useCallback(() => { const d = st.takeDraft(); if (d?.customerId) { const cu = st.byId('customers', d.customerId); setF((x: any) => ({ ...x, customerId: d.customerId, holder: x.holder || cu?.name || '' })); } }, [st.customers.length]));

  const set = (k: string) => (v: any) => setF((p: any) => {
    const n = { ...p, [k]: v };
    if (k === 'start' || k === 'term') n.end = addDays(addMonths(n.start, 12 * (cat === 'life' ? num(n.term) || 1 : 1)), -1);
    if (k === 'subAgentId') n.subShare = v !== 'self' ? st.byId('subAgents', v)?.share || 0 : 0;
    if (k === 'customerId' && v !== '__new') { const cu = st.byId('customers', v); if (cu) { if (!p.holder) n.holder = cu.name; n.subAgentId = cu.subAgentId || 'self'; n.subShare = n.subAgentId !== 'self' ? st.byId('subAgents', n.subAgentId)?.share || 0 : 0; } }
    return n;
  });
  const setSub = (k: string) => (v: any) => setF((p: any) => ({ ...p, [cat]: { ...p[cat], [k]: v } }));
  const setRider = (i: number, k: string) => (v: any) => setF((p: any) => { const r = [...p.riders]; r[i] = { ...r[i], [k]: v }; return { ...p, riders: r }; });
  const t = computeTotals({ net: f.net, gstPct: f.gstPct, riders: f.riders });
  const cm = commissionOf(f);
  const instOn = !['Yearly', 'Single'].includes(f.mode);
  const custOpts = useMemo(() => { const o = [...st.customers].sort((a: any, b: any) => a.name.localeCompare(b.name)).map((c: any) => [c.id, `${c.name}${c.mobile ? ' · ' + c.mobile : ''}`]); if (newCust) o.unshift(['__new', 'New: ' + newCust.name + ' (from scan)']); return o; }, [st.customers, newCust]);
  const insList = insurerList(cat, st.profile?.insurers || []);
  const insVal = f.insurer && !insList.includes(f.insurer) ? '__other' : f.insurer;
  const A = (k: string) => ai.has(k);
  const S = f[cat] || {};

  const scan = async (kind: 'policy' | 'rc') => {
    const r = await pickAndScan(st, cat, kind, setBusy); if (!r) return;
    if (kind === 'rc') {
      const add: any = {}; const keys: string[] = [];
      ['vehicleNo', 'make', 'year', 'fuel', 'vtype'].forEach((k) => { if (r[k]) { add[k] = k === 'vehicleNo' ? String(r[k]).toUpperCase() : String(r[k]); keys.push('motor.' + k); } });
      setF((p: any) => ({ ...p, motor: { ...p.motor, ...add }, holder: p.holder || r.owner || '' }));
      if (!f.customerId && r.owner) { const cu = st.customers.find((c: any) => c.name.toLowerCase() === String(r.owner).toLowerCase()); if (cu) set('customerId')(cu.id); else { setNewCust({ name: r.owner, street: r.address || '' }); set('customerId')('__new'); } }
      setAi(new Set([...ai, ...keys])); toast('Vehicle details filled'); return;
    }
    const { pre, keys, newCustomer } = scanToPrefill(st, cat, r);
    setF((p: any) => ({ ...p, ...pre, [cat]: { ...p[cat], ...(pre[cat] || {}) } }));
    if (newCustomer && !pre.customerId) { setNewCust(newCustomer); setF((p: any) => ({ ...p, customerId: '__new' })); }
    setAi(new Set(keys));
  };

  const submit = async () => {
    const e: any = {};
    if (!f.customerId) e.customerId = 'Please select a client';
    if (!f.holder?.trim()) e.holder = 'Required';
    if (!f.insurer || (f.insurer === '__other')) e.insurer = 'Required';
    if (!f.policyNo?.trim()) e.policyNo = 'Required';
    if (!f.start) e.start = 'Required'; if (!f.end) e.end = 'Required';
    if (f.start && f.end && f.end < f.start) e.end = 'Must be after start';
    if (!num(f.net)) e.net = 'Required';
    if (cat === 'life' && !num(f.ppt)) e.ppt = 'Required';
    if (cat === 'motor' && !S.vehicleNo) e.vehicleNo = 'Required';
    const dupe = st.policies.find((x: any) => x.id !== f.id && x.policyNo === f.policyNo?.trim() && x.insurer === f.insurer);
    if (dupe) e.policyNo = 'Already saved for ' + st.custName(dupe.customerId);
    setErr(e); if (Object.keys(e).length) { toast('Please fill the highlighted fields'); return; }
    let customerId = f.customerId;
    if (customerId === '__new') {
      const nc = { id: uuid(), type: 'ind', subAgentId: f.subAgentId || 'self', kyc: [], ...newCust, name: newCust?.name || f.holder };
      if (!(await st.save('customers', nc))) return; customerId = nc.id;
    }
    if (!st.profile.insurers?.includes(f.insurer) && !insurerList(cat).includes(f.insurer)) st.saveProfile({ insurers: [...(st.profile.insurers || []), f.insurer] });
    const rec: any = { ...f, customerId, cat, id: f.id || uuid(), policyNo: f.policyNo.trim(), riders: f.riders.filter((r: any) => r.name).map((r: any) => ({ name: r.name, premium: num(r.premium) })), net: num(f.net), gstPct: num(f.gstPct), commPct: num(f.commPct), subShare: num(f.subShare) };
    if (rec[cat]?.vehicleNo) rec[cat].vehicleNo = rec[cat].vehicleNo.toUpperCase();
    ['motor', 'health', 'wc', 'sme'].forEach((k) => { if (k !== cat) delete rec[k]; });
    rec.total = computeTotals(rec).total; rec.commission = commissionOf(rec).comm;
    if (!old) { const first = schedule(rec)[0]; rec.paid = f.payReceived === 'Yes' && first ? [first] : []; }
    delete rec.payReceived; delete rec.renewOf;
    if (!(await st.save('policies', rec))) return;
    if (src) await st.save('policies', { ...src, renewedTo: rec.id });
    toast(old ? 'Policy updated' : 'Policy saved');
    router.replace(`/policies/${rec.id}`);
  };

  return (
    <Screen title={(old ? 'Edit ' : src ? 'Renew ' : 'Add ') + K.name} sub={old ? old.policyNo : src ? 'Renewal of ' + src.policyNo : K.short + ' policy entry'}
      footer={<Btn v="pri" style={{ flex: 1 }} icon="checkmark" title={`Submit policy (${inr(t.total)})`} onPress={submit} />}>
      {!old ? (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontWeight: '700', fontSize: 15 }}>Upload policy PDF</Text><Pill text={`${st.usage?.scans || 0}/${st.plan?.scans_per_month ?? 0} scans`} tone="green" /></View>
          <Text style={{ color: C.mut, fontSize: 12.5 }}>AI reads the client, company, policy number, dates and premium and fills this form.</Text>
          <Btn v="amb" icon="cloud-upload-outline" title="Choose PDF / photo" onPress={() => scan('policy')} />
          {ai.size ? <Note warn>AI filled {ai.size} fields — they are highlighted. Please check them before submitting.</Note> : null}
        </Card>
      ) : null}
      <Acc n={1} title="Required details" badge="Mandatory" open>
        <Select label="Client name" req value={f.customerId} options={custOpts} onChange={set('customerId')} error={err.customerId} placeholder="Select client" ai={!!newCust && f.customerId === '__new'}
          link={<Text onPress={() => { st.setDraft(newCust || {}); router.push({ pathname: '/customer-form', params: { ret: 'policy' } }); }} style={{ color: C.pri, fontWeight: '700', fontSize: 12.5 }}>+ New client</Text>} />
        <Field label="Policy holder" req value={f.holder} onChangeText={set('holder')} ai={A('holder')} error={err.holder} />
        <Select label="Sub-agent" req value={f.subAgentId} options={st.agentOpts()} onChange={set('subAgentId')} />
        <Select label="Insurance company" req value={insVal} options={[...insList, ['__other', 'Other (type name)']]} onChange={(v: string) => set('insurer')(v === '__other' ? '__other' : v)} ai={A('insurer')} error={err.insurer} />
        {insVal === '__other' ? <Field label="Company name" value={f.insurer === '__other' ? '' : f.insurer} onChangeText={set('insurer')} /> : null}
        <Select label="Payment mode" req value={f.mode} options={MODES} onChange={set('mode')} ai={A('mode')} />
        <Field label="Policy number" req value={f.policyNo} onChangeText={set('policyNo')} ai={A('policyNo')} error={err.policyNo} autoCapitalize="characters" />
        <DateField label="Policy booking date" value={f.bookingDate} onChange={set('bookingDate')} />
        <View style={{ flexDirection: 'row', gap: 10 }}><DateField label="Start date" req value={f.start} onChange={set('start')} ai={A('start')} error={err.start} /><DateField label="End date" req value={f.end} onChange={set('end')} ai={A('end')} error={err.end} /></View>
        <Grid>
          <Field label="Policy term (years)" value={f.term} onChangeText={set('term')} keyboardType="numeric" ai={A('term')} />
          {cat === 'life' ? <Field label="Premium paying term (yrs)" req value={f.ppt} onChangeText={set('ppt')} keyboardType="numeric" ai={A('ppt')} error={err.ppt} /> : <Field label="GST %" value={f.gstPct} onChangeText={set('gstPct')} keyboardType="numeric" />}
        </Grid>
        <Grid>
          <Field label={instOn ? 'Net premium / installment (₹)' : 'Net premium (₹)'} req value={f.net} onChangeText={set('net')} keyboardType="numeric" ai={A('net')} error={err.net} />
          {cat === 'life' ? <Field label="GST %" value={f.gstPct} onChangeText={set('gstPct')} keyboardType="numeric" /> : <View />}
        </Grid>
        <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12 }}><Text style={{ fontWeight: '700', fontSize: 12 }}>Total premium</Text><Text style={{ color: C.mut, fontSize: 12 }}>Net {inr(t.base)} + GST ({num(f.gstPct)}%) {inr(t.gstAmt)}</Text><Text style={{ fontSize: 24, fontWeight: '800', color: C.pri }}>{inr(t.total)}</Text></View>
      </Acc>
      <Acc n={2} title="Policy details & features" badge="Optional">
        {cat === 'life' ? <>
          <Field label="Plan name" value={f.plan} onChangeText={set('plan')} ai={A('plan')} />
          <Select label="Plan type" value={f.ptype} options={PTYPES} onChange={set('ptype')} ai={A('ptype')} />
          <Field label="Sum assured (₹)" value={f.sumAssured} onChangeText={set('sumAssured')} keyboardType="numeric" ai={A('sumAssured')} />
          <DateField label="Maturity date" value={f.maturity} onChange={set('maturity')} ai={A('maturity')} />
        </> : null}
        {cat === 'health' ? <>
          <Field label="Plan name" value={f.plan} onChangeText={set('plan')} ai={A('plan')} />
          <Select label="Cover type" value={S.floater} options={['Individual', 'Family Floater', 'Senior Citizen', 'Group', 'Top-up']} onChange={setSub('floater')} ai={A('health.floater')} />
          <Grid><Field label="Members covered" value={S.members} onChangeText={setSub('members')} keyboardType="numeric" ai={A('health.members')} /><Field label="Sum insured (₹)" value={S.sumInsured} onChangeText={setSub('sumInsured')} keyboardType="numeric" ai={A('health.sumInsured')} /></Grid>
          <Field label="Member names" value={S.names} onChangeText={setSub('names')} placeholder="Self, spouse, 2 children" />
        </> : null}
        {cat === 'motor' ? <>
          <Btn icon="scan-outline" title="Scan RC book to fill vehicle" onPress={() => scan('rc')} />
          <Field label="Vehicle number" req value={S.vehicleNo} onChangeText={(v: string) => setSub('vehicleNo')(v.toUpperCase())} ai={A('motor.vehicleNo')} error={err.vehicleNo} autoCapitalize="characters" />
          <Select label="Vehicle type" value={S.vtype} options={['Private Car', 'Two Wheeler', 'Commercial', 'Taxi', 'Tractor']} onChange={setSub('vtype')} ai={A('motor.vtype')} />
          <Grid><Field label="Make & model" value={S.make} onChangeText={setSub('make')} ai={A('motor.make')} /><Field label="Mfg. year" value={S.year} onChangeText={setSub('year')} keyboardType="numeric" ai={A('motor.year')} /></Grid>
          <Grid><Select label="Cover" value={S.cover} options={['Comprehensive', 'Third party only', 'Own damage only']} onChange={setSub('cover')} ai={A('motor.cover')} /><Select label="Fuel" value={S.fuel} options={['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid']} onChange={setSub('fuel')} /></Grid>
          <Grid><Field label="IDV (₹)" value={S.idv} onChangeText={setSub('idv')} keyboardType="numeric" ai={A('motor.idv')} /><Select label="NCB %" value={S.ncb != null ? String(S.ncb) : ''} options={['0', '20', '25', '35', '45', '50']} onChange={setSub('ncb')} ai={A('motor.ncb')} /></Grid>
          <Grid><Field label="OD premium (₹)" value={S.od} onChangeText={setSub('od')} keyboardType="numeric" ai={A('motor.od')} /><Field label="TP premium (₹)" value={S.tp} onChangeText={setSub('tp')} keyboardType="numeric" ai={A('motor.tp')} /></Grid>
        </> : null}
        {cat === 'wc' ? <>
          <Grid><Field label="No. of employees" value={S.employees} onChangeText={setSub('employees')} keyboardType="numeric" ai={A('wc.employees')} /><Field label="Monthly wages (₹)" value={S.wages} onChangeText={setSub('wages')} keyboardType="numeric" ai={A('wc.wages')} /></Grid>
          <Field label="Nature of work" value={S.occupation} onChangeText={setSub('occupation')} ai={A('wc.occupation')} />
          <Field label="Work location" value={S.location} onChangeText={setSub('location')} />
        </> : null}
        {cat === 'sme' ? <>
          <Field label="Product / plan name" value={f.plan} onChangeText={set('plan')} ai={A('plan')} />
          <Select label="Cover" value={S.product} options={['Fire', 'Burglary', 'Marine', 'Package', 'Shopkeeper', 'Office package', 'Engineering']} onChange={setSub('product')} ai={A('sme.product')} />
          <Field label="Sum insured (₹)" value={S.sumInsured} onChangeText={setSub('sumInsured')} keyboardType="numeric" ai={A('sme.sumInsured')} />
          <Field label="Risk location" value={S.location} onChangeText={setSub('location')} ai={A('sme.location')} />
        </> : null}
      </Acc>
      {['life', 'health', 'motor'].includes(cat) ? (
        <Acc n={3} title={cat === 'motor' ? 'Add-ons' : 'Riders'} badge="Optional">
          {f.riders.map((r: any, i: number) => <Grid key={i}><Field label={(cat === 'motor' ? 'Add-on ' : 'Rider ') + (i + 1)} value={r.name} onChangeText={setRider(i, 'name')} placeholder={cat === 'motor' ? 'Zero depreciation' : 'Accidental death benefit'} /><Field label="Premium (₹)" value={r.premium} onChangeText={setRider(i, 'premium')} keyboardType="numeric" /></Grid>)}
        </Acc>
      ) : null}
      <Acc n={4} title="Installment auto-pay period" badge="Conditional">
        {instOn ? <>
          <Select label="Auto-pay method" value={f.autopay} options={['None', 'NACH / ECS', 'UPI AutoPay', 'Card standing instruction', 'Salary deduction']} onChange={set('autopay')} />
          <Grid><Field label="Debit day of month" value={f.autopayDay} onChangeText={set('autopayDay')} keyboardType="numeric" /><Field label="Bank" value={f.autopayBank} onChangeText={set('autopayBank')} /></Grid>
        </> : <Text style={{ color: C.mut }}>Only needed for half-yearly, quarterly or monthly modes.</Text>}
      </Acc>
      <Acc n={5} title="Commission & sub-agent payout" badge="Auto-calc">
        <Grid><Field label="Commission % on net" value={f.commPct} onChangeText={set('commPct')} keyboardType="numeric" /><Field label="Sub-agent share %" value={f.subShare} onChangeText={set('subShare')} keyboardType="numeric" /></Grid>
        <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12 }}><Text style={{ color: C.mut, fontSize: 12 }}>Commission {inr(cm.comm)} · sub-agent {inr(cm.sub)}</Text><Text style={{ fontSize: 18, fontWeight: '800', color: C.pri }}>Your share {inr(cm.own)}</Text></View>
      </Acc>
      <Acc n={6} title="Nominee & bank details" badge="Optional">
        <Field label="Nominee name" value={f.nominee} onChangeText={set('nominee')} ai={A('nominee')} />
        <Grid><Field label="Relationship" value={f.nomineeRel} onChangeText={set('nomineeRel')} ai={A('nomineeRel')} /><Field label="Nominee age" value={f.nomineeAge} onChangeText={set('nomineeAge')} keyboardType="numeric" /></Grid>
        <Grid><Field label="Bank name" value={f.bankName} onChangeText={set('bankName')} /><Field label="IFSC" value={f.ifsc} onChangeText={set('ifsc')} autoCapitalize="characters" /></Grid>
      </Acc>
      <Acc n={7} title="Payment collection" badge="Optional">
        {!old ? <Select label="First premium received?" value={f.payReceived} options={['Yes', 'No']} onChange={set('payReceived')} /> : null}
        <Grid><Select label="Method" value={f.payMethod} options={['Cash', 'Cheque', 'UPI', 'Online', 'NEFT / RTGS', 'Card']} onChange={set('payMethod')} /><Field label="Receipt / ref no." value={f.payRef} onChangeText={set('payRef')} /></Grid>
      </Acc>
      <Acc n={8} title="Advance details" badge="Optional">
        {cat === 'life' ? <Select label="Policy status" value={f.statusOverride || 'Auto'} options={['Auto', 'Holiday', 'Paid-up', 'Lapsed', 'Surrendered']} onChange={set('statusOverride')} /> : null}
        <Field label="Previous policy no." value={f.prevPolicy} onChangeText={set('prevPolicy')} />
        <Field label="Remarks" value={f.remarks} onChangeText={set('remarks')} multiline />
      </Acc>
      <Busy visible={busy} />
    </Screen>
  );
}
