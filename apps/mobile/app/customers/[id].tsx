import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Cat, digits, fmtD, waLink } from '../../src/lib/domain';
import { removeFilesFor } from '../../src/lib/docs';
import { useStore } from '../../src/lib/store';
import { DocsCard } from '../../src/ui/docs';
import { Btn, C, Card, confirm, Empty, H2, HeaderBtn, KV, Pill, Screen } from '../../src/ui/kit';
import { CatSheet, PolicyRow } from '../../src/ui/parts';

export default function Customer() {
  const { id } = useLocalSearchParams<{ id: string }>(); const st = useStore(); const [sheet, setSheet] = useState(false);
  const c = st.byId('customers', id);
  if (!c) return <Screen title="Customer"><Empty title="Customer not found" /></Screen>;
  const pols = st.policies.filter((p: any) => p.customerId === c.id).sort((a: any, b: any) => (b.start || '').localeCompare(a.start || ''));
  const del = () => confirm(`Delete ${c.name}?`, pols.length ? `This also deletes ${pols.length} policies, their claims and all files. This cannot be undone.` : 'This also deletes their files. This cannot be undone.', 'Delete', async () => { if (!(await removeFilesFor(st, { customerId: c.id }))) return; if (await st.remove('customers', c.id)) router.back(); });
  return (
    <Screen title={c.name} sub={c.type === 'corp' ? 'Corporate client' : 'Individual client'} right={<HeaderBtn icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/customer-form', params: { id: c.id } })} />}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn style={{ flex: 1 }} icon="call-outline" title="Call" onPress={() => Linking.openURL('tel:' + digits(c.mobile))} />
        <Btn style={{ flex: 1 }} v="wa" icon="logo-whatsapp" title="WhatsApp" onPress={() => Linking.openURL(waLink(c.mobile, `Hello ${c.name},`))} />
        <Btn style={{ flex: 1 }} v="pri" icon="add" title="Policy" onPress={() => setSheet(true)} />
      </View>
      <Card>
        <KV k="Mobile" v={c.mobile} /><KV k="Alternate" v={c.alt} /><KV k="Email" v={c.email} /><KV k="Sub-agent" v={st.agentName(c.subAgentId)} />
        <KV k="Address" v={[c.street, c.city, c.state, c.pincode].filter(Boolean).join(', ')} /><KV k="Date of birth" v={c.dob && fmtD(c.dob)} /><KV k="Anniversary" v={c.anniversary && fmtD(c.anniversary)} />
        <KV k="Occupation" v={[c.empType, c.employer].filter(Boolean).join(' · ')} /><KV k="PAN" v={c.pan || c.cpan} /><KV k="GST" v={c.gst || c.gstin} /><KV k="Turnover" v={c.turnover} /><KV k="DL expiry" v={c.dlExpiry && fmtD(c.dlExpiry)} last />
      </Card>
      {(c.kyc || []).length ? <Card style={{ gap: 8 }}><Text style={{ fontWeight: '700' }}>KYC documents</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{c.kyc.map((k: string) => <Pill key={k} text={'✓ ' + k} tone="green" />)}</View></Card> : null}
      {c.notes ? <Card><Text style={{ fontWeight: '700' }}>Notes</Text><Text style={{ marginTop: 6, color: C.ink }}>{c.notes}</Text></Card> : null}
      <H2 right={<Text style={{ color: C.mut }}>{pols.length}</Text>}>Policies</H2>
      {pols.length ? <Card flush>{pols.map((p: any, i: number) => <PolicyRow key={p.id} p={p} last={i === pols.length - 1} />)}</Card> : <Empty icon="shield-outline" title="No policies yet" msg="Add this customer's first policy." />}
      <DocsCard customerId={c.id} defaultKind="Aadhaar Card" title="KYC & documents" />
      <Btn v="dang" icon="trash-outline" title="Delete customer" onPress={del} />
      <CatSheet visible={sheet} mode="add" onClose={() => setSheet(false)} onPick={(cat: Cat) => router.push({ pathname: '/policy-form', params: { cat, cid: c.id } })} />
    </Screen>
  );
}
