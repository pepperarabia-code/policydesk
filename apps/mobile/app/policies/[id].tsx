import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { CATS, commissionOf, daysTo, digits, fmtD, inr, nextDue, num, polStatus, reminderText, schedule, today, waLink } from '../../src/lib/domain';
import { removeFilesFor } from '../../src/lib/docs';
import { useStore } from '../../src/lib/store';
import { DocsCard } from '../../src/ui/docs';
import { Btn, C, Card, confirm, Empty, H2, HeaderBtn, KV, Pill, Row, Screen, toast } from '../../src/ui/kit';

export default function Policy() {
  const { id } = useLocalSearchParams<{ id: string }>(); const st = useStore();
  const x = st.byId('policies', id);
  if (!x) return <Screen title="Policy"><Empty title="Policy not found" /></Screen>;
  const c = st.byId('customers', x.customerId) || {}; const K = CATS[x.cat];
  const nd = nextDue(x); const status = polStatus(x); const cm = commissionOf(x);
  const sch = schedule(x); const paid = new Set(x.paid || []); const ndIdx = nd ? sch.indexOf(nd) : sch.length; const shown = sch.slice(Math.max(0, ndIdx - 3), ndIdx + 4);
  const m = x.motor || {}, h = x.health || {}, w = x.wc || {}, sm = x.sme || {};
  const item = { p: x, kind: x.cat !== 'life' && !nd ? 'Renewal' : 'Premium', date: nd || x.end, amount: num(x.total) };
  const claims = st.claims.filter((k: any) => k.policyId === x.id), endos = st.endorsements.filter((k: any) => k.policyId === x.id);
  const markPaid = () => confirm('Mark premium as paid?', `${inr(x.total)} due ${fmtD(nd)} for ${c.name}.`, 'Mark paid', async () => { if (await st.save('policies', { ...x, paid: [...(x.paid || []), nd], lastPaidOn: today() })) toast('Premium marked paid'); }, false);
  const del = () => confirm('Delete this policy?', 'Its claims, endorsements and files are deleted too. This cannot be undone.', 'Delete', async () => { if (!(await removeFilesFor(st, { policyId: x.id }))) return; if (await st.remove('policies', x.id)) router.back(); });
  return (
    <Screen title={K.name} sub={x.policyNo} right={<HeaderBtn icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/policy-form', params: { cat: x.cat, id: x.id } })} />}>
      <View style={{ backgroundColor: C.pri, borderRadius: 18, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: C.onPri, fontSize: 12, fontWeight: '600' }}>{K.short.toUpperCase()} · {x.insurer}</Text><View style={{ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={{ fontSize: 11.5, fontWeight: '700' }}>{status}</Text></View></View>
        <View><Text style={{ color: '#fff', fontSize: 22, fontWeight: '700' }}>{x.holder || c.name}</Text><Text style={{ color: C.onPri, fontSize: 12.5 }}>{x.plan || (m.vehicleNo ? `${m.vehicleNo} · ${m.make || ''}` : '')}</Text></View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, backgroundColor: C.priD, borderRadius: 12, padding: 10 }}><Text style={{ color: C.onPri, fontSize: 12 }}>Premium ({x.mode})</Text><Text style={{ color: '#fff', fontWeight: '700', fontSize: 17 }}>{inr(x.total)}</Text></View>
          <View style={{ flex: 1, backgroundColor: C.amb, borderRadius: 12, padding: 10 }}><Text style={{ fontSize: 12 }}>{nd ? 'Next due' : x.cat === 'life' ? 'Maturity' : 'Renews on'}</Text><Text style={{ fontWeight: '700', fontSize: 17 }}>{fmtD(nd || x.maturity || x.end)}</Text></View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn style={{ flex: 1 }} v="wa" icon="logo-whatsapp" title="Remind" onPress={() => Linking.openURL(waLink(c.mobile, reminderText(item, c, st.profile)))} />
        {nd ? <Btn style={{ flex: 1 }} icon="cash-outline" title="Paid" onPress={markPaid} /> : <Btn style={{ flex: 1 }} icon="call-outline" title="Call" onPress={() => Linking.openURL('tel:' + digits(c.mobile))} />}
        {x.cat !== 'life' && !x.renewedTo ? <Btn style={{ flex: 1 }} v="pri" title="Renew" onPress={() => router.push({ pathname: '/policy-form', params: { cat: x.cat, renewOf: x.id } })} /> : <Btn style={{ flex: 1 }} icon="person-outline" title="Client" onPress={() => router.push(`/customers/${c.id}`)} />}
      </View>
      {x.renewedTo ? <Btn title="Renewed — open the new policy" onPress={() => router.push(`/policies/${x.renewedTo}`)} /> : null}
      <Card>
        <KV k="Client" v={c.name} /><KV k="Policy no." v={x.policyNo} /><KV k="Insurer" v={x.insurer} /><KV k="Sub-agent" v={st.agentName(x.subAgentId)} /><KV k="Booked on" v={x.bookingDate && fmtD(x.bookingDate)} /><KV k="Period" v={`${fmtD(x.start)} – ${fmtD(x.end)}`} />
        {x.cat === 'life' ? <><KV k="Plan type" v={x.ptype} /><KV k="Sum assured" v={x.sumAssured && inr(x.sumAssured)} /><KV k="Paying term" v={x.ppt && x.ppt + ' years'} /><KV k="Maturity" v={x.maturity && fmtD(x.maturity)} /></> : null}
        {x.cat === 'motor' ? <><KV k="Vehicle" v={m.vehicleNo} /><KV k="Type" v={m.vtype} /><KV k="Make & model" v={[m.make, m.year].filter(Boolean).join(' · ')} /><KV k="Cover" v={m.cover} /><KV k="IDV" v={m.idv && inr(m.idv)} /><KV k="NCB" v={m.ncb !== undefined && m.ncb !== '' ? m.ncb + '%' : ''} /></> : null}
        {x.cat === 'health' ? <><KV k="Cover type" v={h.floater} /><KV k="Members" v={h.members} /><KV k="Sum insured" v={h.sumInsured && inr(h.sumInsured)} /></> : null}
        {x.cat === 'wc' ? <><KV k="Employees" v={w.employees} /><KV k="Monthly wages" v={w.wages && inr(w.wages)} /><KV k="Work" v={w.occupation} /></> : null}
        {x.cat === 'sme' ? <><KV k="Cover" v={sm.product} /><KV k="Sum insured" v={sm.sumInsured && inr(sm.sumInsured)} /><KV k="Location" v={sm.location} /></> : null}
        {(x.riders || []).map((r: any, i: number) => <KV key={i} k={r.name} v={inr(r.premium)} />)}
        <KV k="Net + GST" v={`${inr(x.net)} + ${num(x.gstPct)}%`} /><KV k="Nominee" v={[x.nominee, x.nomineeRel].filter(Boolean).join(' · ')} /><KV k="Remarks" v={x.remarks} last />
      </Card>
      {sch.length > 1 ? <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}><Text style={{ fontWeight: '700' }}>Premium schedule</Text><Text style={{ color: C.mut, fontSize: 12 }}>{paid.size} of {sch.length} paid</Text></View>
        {shown.map((d) => <View key={d} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}><Text>{fmtD(d)}</Text>{paid.has(d) ? <Pill text="Paid" tone="green" /> : daysTo(d)! < 0 ? <Pill text="Overdue" tone="red" /> : <Pill text="Upcoming" />}</View>)}</Card> : null}
      <Card><Text style={{ fontWeight: '700', marginBottom: 4 }}>Commission</Text><KV k={`Commission (${num(x.commPct)}%)`} v={inr(cm.comm)} />{cm.sub ? <KV k={`${st.agentName(x.subAgentId)} (${num(x.subShare)}%)`} v={inr(cm.sub)} /> : null}<KV k="Your share" v={inr(cm.own)} last /></Card>
      <H2>Claims & endorsements</H2>
      <Card flush>
        {claims.map((k: any) => <Row key={k.id} icon="clipboard-outline" title={`${k.type} claim · ${inr(k.claimed)}`} sub={fmtD(k.date)} right={<Pill text={k.status} tone={k.status === 'Settled' || k.status === 'Approved' ? 'green' : k.status === 'Rejected' ? 'red' : 'amber'} />} onPress={() => router.push({ pathname: '/claim-form', params: { id: k.id } })} />)}
        {endos.map((k: any) => <Row key={k.id} icon="document-attach-outline" iconColor={C.vio} iconBg={C.vioT} title={k.type} sub={fmtD(k.date)} right={<Pill text={k.status} tone={k.status === 'Approved' ? 'green' : k.status === 'Rejected' ? 'red' : 'blue'} />} onPress={() => router.push({ pathname: '/endorsement-form', params: { id: k.id } })} />)}
        <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 12 }}><Btn small style={{ flex: 1 }} icon="add" title="Claim" onPress={() => router.push({ pathname: '/claim-form', params: { policy: x.id } })} /><Btn small style={{ flex: 1 }} icon="add" title="Endorsement" onPress={() => router.push({ pathname: '/endorsement-form', params: { policy: x.id } })} /></View>
      </Card>
      <DocsCard policyId={x.id} customerId={x.customerId} title="Policy documents" />
      <Btn v="dang" icon="trash-outline" title="Delete policy" onPress={del} />
    </Screen>
  );
}
