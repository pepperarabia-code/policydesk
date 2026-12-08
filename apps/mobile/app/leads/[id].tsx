import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { addDays, CATS, digits, fmtD, LEAD_STATUS, LEAD_TONE, today, uuid, waLink } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Card, confirm, DateField, Empty, Field, H2, HeaderBtn, KV, Pill, Screen, toast } from '../../src/ui/kit';

export default function Lead() {
  const { id } = useLocalSearchParams<{ id: string }>(); const st = useStore(); const l = st.byId('leads', id);
  const [note, setNote] = useState(''); const [fu, setFu] = useState(addDays(today(), 2));
  if (!l) return <Screen title="Lead"><Empty title="Lead not found" /></Screen>;
  const K = (CATS as any)[l.cat];
  const convert = async () => {
    let c = st.customers.find((x: any) => digits(x.mobile) && digits(x.mobile) === digits(l.mobile));
    if (!c) { c = { id: uuid(), type: 'ind', name: l.name, mobile: l.mobile, subAgentId: l.subAgentId && l.subAgentId !== 'pool' ? l.subAgentId : 'self', kyc: [], notes: l.need || '' }; if (!(await st.save('customers', c))) return; }
    await st.save('leads', { ...l, status: 'Converted', customerId: c.id }); toast('Converted — add their policy');
    router.replace(`/customers/${c.id}`);
  };
  return (
    <Screen title={l.name} sub={`${K?.short || ''} lead · ${l.source || ''}`} right={<HeaderBtn icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/lead-form', params: { id: l.id } })} />}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn style={{ flex: 1 }} icon="call-outline" title="Call" onPress={() => Linking.openURL('tel:' + digits(l.mobile))} />
        <Btn style={{ flex: 1 }} v="wa" icon="logo-whatsapp" title="WhatsApp" onPress={() => Linking.openURL(waLink(l.mobile, `Hello ${l.name}, this is ${st.profile?.name}${st.profile?.agency ? ' from ' + st.profile.agency : ''} regarding your ${K?.short || ''} insurance enquiry.`))} />
      </View>
      <Card><KV k="Mobile" v={l.mobile} /><KV k="Requirement" v={l.need || '—'} /><KV k="Assigned to" v={!l.subAgentId || l.subAgentId === 'pool' ? 'Unassigned' : st.agentName(l.subAgentId)} /><KV k="Next follow-up" v={l.followUp ? fmtD(l.followUp) : '—'} /><KV k="Added" v={fmtD(l.createdAt)} last /></Card>
      <H2>Status</H2>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{LEAD_STATUS.map((s) => <Pressable key={s} onPress={() => st.save('leads', { ...l, status: s })}><View style={{ opacity: s === l.status ? 1 : 0.55 }}><Pill text={s} tone={LEAD_TONE[s]} /></View></Pressable>)}</ScrollView>
      <Card style={{ gap: 10 }}>
        <Text style={{ fontWeight: '700' }}>Log a call or note</Text>
        <Field label="What happened?" value={note} onChangeText={setNote} multiline placeholder="e.g. Asked for quote with ₹10L cover" />
        <DateField label="Next follow-up" value={fu} onChange={setFu} />
        <Btn v="pri" title="Save note" onPress={async () => { if (!note.trim()) return; if (await st.save('leads', { ...l, notes: [...(l.notes || []), { d: today(), text: note.trim() }], followUp: fu || l.followUp, status: l.status === 'New' ? 'Follow-up' : l.status })) { setNote(''); toast('Note saved'); } }} />
      </Card>
      {(l.notes || []).length ? <Card>{[...l.notes].reverse().map((n: any, i: number) => <View key={i} style={{ paddingVertical: 8, borderBottomWidth: i === l.notes.length - 1 ? 0 : 1, borderBottomColor: C.line }}><Text style={{ fontWeight: '600' }}>{n.text}</Text><Text style={{ color: C.mut, fontSize: 12 }}>{fmtD(n.d)}</Text></View>)}</Card> : null}
      {l.status !== 'Converted' ? <Btn v="amb" icon="person-add-outline" title="Convert to customer" onPress={convert} /> : l.customerId ? <Btn title="Open customer" onPress={() => router.push(`/customers/${l.customerId}`)} /> : null}
      <Btn v="dang" icon="trash-outline" title="Delete lead" onPress={() => confirm('Delete this lead?', 'This cannot be undone.', 'Delete', async () => { if (await st.remove('leads', l.id)) router.back(); })} />
    </Screen>
  );
}
