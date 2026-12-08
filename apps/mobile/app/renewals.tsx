import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { CATS, CAT_KEYS, daysTo, dueItems, dueLabel, fmtDS, inr, reminderText, today, waLink } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, Chips, confirm, Empty, Icon, Note, Screen, Search, toast } from '../src/ui/kit';

export default function Renewals() {
  const st = useStore(); const [c, setC] = useState('all'); const [w, setW] = useState('30'); const [q, setQ] = useState('');
  const all = dueItems(st.policies, +w);
  const list = all.filter((i: any) => c === 'all' || i.p.cat === c).filter((i: any) => !q || [st.custName(i.p.customerId), i.p.policyNo, i.p.motor?.vehicleNo].join(' ').toLowerCase().includes(q.toLowerCase()));
  const total = list.reduce((s: number, i: any) => s + i.amount, 0);
  const on = st.profile?.autoRemind !== false; const waOn = (st.plan?.whatsapp_per_month || 0) > 0;
  const paid = (p: any, d: string) => confirm('Mark premium as paid?', `${inr(p.total)} due ${fmtDS(d)}`, 'Mark paid', async () => { if (await st.save('policies', { ...p, paid: [...(p.paid || []), d], lastPaidOn: today() })) toast('Marked paid'); }, false);
  return (
    <Screen title="Renewal & due premium" sub={`${list.length} due · ${inr(total)} to collect`}>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.waT, borderColor: 'transparent' }}>
        <Icon name="logo-whatsapp" color="#fff" bg={C.wa} />
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>WhatsApp auto-reminders</Text><Text style={{ color: C.wa, fontSize: 12 }}>{!waOn ? 'Included in paid plans' : on ? `On — ${st.profile?.remindDays || '7,1'} days before due` : 'Off'}</Text></View>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={() => (waOn ? st.saveProfile({ autoRemind: !on }) : router.push('/settings/plan'))} style={{ width: 52, height: 30, borderRadius: 15, backgroundColor: on && waOn ? C.wa : C.line, padding: 3, alignItems: on && waOn ? 'flex-end' : 'flex-start' }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} /></Pressable>
      </Card>
      {!waOn ? <Note>On the free trial, tap Remind to send from your own WhatsApp.</Note> : null}
      <Search value={q} onChangeText={setQ} placeholder="Customer, mobile or policy no." />
      <Chips value={c} onChange={setC} items={[['all', 'All', all.length], ...CAT_KEYS.map((k) => [k, CATS[k].short, all.filter((i: any) => i.p.cat === k).length])]} />
      <Chips value={w} onChange={setW} items={[['7', 'Next 7 days'], ['30', 'Next 30 days'], ['60', 'Next 60 days']]} />
      {list.length ? list.map((i: any) => { const cu = st.byId('customers', i.p.customerId) || {}; const dd = daysTo(i.date); return (
        <Card key={i.p.id + i.date} style={{ gap: 10 }}>
          <Pressable onPress={() => router.push(`/policies/${i.p.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Icon name={CATS[i.p.cat as keyof typeof CATS].icon} color={CATS[i.p.cat as keyof typeof CATS].color} bg={C.soft} />
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', fontSize: 15 }}>{cu.name}</Text><Text style={{ color: C.mut, fontSize: 12.5 }}>{i.kind} · {i.p.motor?.vehicleNo || i.p.plan || CATS[i.p.cat as keyof typeof CATS].short} · {inr(i.amount)}</Text><Text style={{ fontWeight: '700', fontSize: 12.5, color: dd! < 0 ? C.red : C.ambInk }}>{dueLabel(dd)} · {fmtDS(i.date)}</Text></View>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn small v="wa" style={{ flex: 1 }} icon="logo-whatsapp" title="Remind" onPress={() => Linking.openURL(waLink(cu.mobile, reminderText(i, cu, st.profile)))} />
            {i.kind === 'Renewal' ? <Btn small v="pri" style={{ flex: 1 }} title="Renew" onPress={() => router.push({ pathname: '/policy-form', params: { cat: i.p.cat, renewOf: i.p.id } })} /> : <Btn small v="pri" style={{ flex: 1 }} title="Mark paid" onPress={() => paid(i.p, i.date)} />}
          </View>
        </Card>); }) : <Empty icon="calendar-outline" title="No data found" msg="No upcoming renewals or premium dues in this window." />}
    </Screen>
  );
}
