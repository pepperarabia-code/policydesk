import { router } from 'expo-router';
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { CATS, daysTo, dueLabel, fmtDS, inr, outstanding, reminderText, today, waLink } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, confirm, Empty, Row, Screen, toast } from '../src/ui/kit';

export default function Outstanding() {
  const st = useStore(); const list = outstanding(st.policies); const tot = list.reduce((s: number, i: any) => s + i.amount, 0);
  return (
    <Screen title="Payment outstanding" sub={`${list.length} unpaid installments`}>
      <View style={{ backgroundColor: C.red, borderRadius: 18, padding: 16 }}><Text style={{ color: '#fff', opacity: 0.85, fontSize: 12 }}>Overdue premium</Text><Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{inr(tot)}</Text></View>
      {list.length ? list.map((i: any) => { const cu = st.byId('customers', i.p.customerId) || {}; return (
        <Card key={i.p.id + i.date} style={{ gap: 8 }}>
          <Row title={cu.name} sub={`${CATS[i.p.cat as keyof typeof CATS].short} · ${i.p.policyNo || ''} · ${inr(i.amount)}`} sub2={`${dueLabel(daysTo(i.date))} · ${fmtDS(i.date)}`} sub2Color={C.red} onPress={() => router.push(`/policies/${i.p.id}`)} last />
          <View style={{ flexDirection: 'row', gap: 8 }}><Btn small v="wa" style={{ flex: 1 }} icon="logo-whatsapp" title="Remind" onPress={() => Linking.openURL(waLink(cu.mobile, reminderText({ ...i, kind: 'Premium' }, cu, st.profile)))} /><Btn small v="pri" style={{ flex: 1 }} title="Mark paid" onPress={() => confirm('Mark paid?', `${inr(i.amount)} due ${fmtDS(i.date)}`, 'Mark paid', async () => { if (await st.save('policies', { ...i.p, paid: [...(i.p.paid || []), i.date], lastPaidOn: today() })) toast('Marked paid'); }, false)} /></View>
        </Card>); }) : <Empty icon="cash-outline" title="Nothing outstanding" msg="Every due premium is marked paid." />}
    </Screen>
  );
}
