import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { AlertPref, getAlertPref, setAlerts } from '../../src/lib/alerts';
import { addDays, dueItems, fmtD, templateText, today } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Card, Field, Note, Screen, toast } from '../../src/ui/kit';

const cleanDays = (s: string) => [...new Set(s.split(',').map((d) => parseInt(d, 10)).filter((n) => n >= 0 && n <= 60))].sort((a, b) => b - a);

export default function Reminders() {
  const st = useStore(); const [days, setDays] = useState(st.profile?.remindDays || '7,1'); const [on, setOn] = useState(st.profile?.autoRemind !== false);
  const list = cleanDays(days);
  const next = dueItems(st.policies, 60).filter((x: any) => x.date >= today()).sort((a: any, b: any) => a.date.localeCompare(b.date))[0];
  const sample = next || { p: { cat: 'motor', policyNo: 'OG-24-1234-5678' }, date: addDays(today(), 7), amount: 12450 };
  const cust = next ? st.byId('customers', next.p.customerId) : { name: 'Anita Sharma' };
  const allowance = st.plan?.whatsapp_per_month ?? 0; const used = st.usage?.whatsapp || 0;
  const [phone, setPhone] = useState<AlertPref>(null);
  useEffect(() => { getAlertPref().then(setPhone); }, []);
  const togglePhone = async (v: boolean) => {
    const on = await setAlerts(v); setPhone(on ? 'on' : 'off');
    if (v && !on) Alert.alert('Notifications are off', "Allow notifications for PolicyDesk in your phone's Settings, then turn this on again.");
  };
  const save = async () => { if (await st.saveProfile({ remindDays: list.join(',') || '7,1', autoRemind: on })) { toast('Saved'); router.back(); } };
  return (
    <Screen title="Reminder settings" footer={<Btn v="pri" style={{ flex: 1 }} title="Save" onPress={save} />}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ fontWeight: '600' }}>Automatic WhatsApp reminders</Text><Switch value={on} onValueChange={setOn} trackColor={{ true: C.pri }} /></View>
        <Field label="Days before due date (comma separated)" value={days} onChangeText={setDays} keyboardType="numbers-and-punctuation" />
        <Text style={{ color: C.mut, fontSize: 12.5 }}>{list.length ? `Sent ${list.map((d) => (d === 0 ? 'on the due date' : `${d} day${d > 1 ? 's' : ''} before`)).join(', ')}.` : 'Enter numbers between 0 and 60, for example 7,1.'}</Text>
        <Text style={{ color: C.mut, fontSize: 12.5 }}>This month: {used} of {allowance} automatic messages used.</Text>
      </Card>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ fontWeight: '600', flex: 1 }}>Alert on this phone at 9 am</Text><Switch value={phone === 'on'} onValueChange={togglePhone} trackColor={{ true: C.pri }} accessibilityLabel="Alert on this phone at 9 am" /></View>
        <Text style={{ color: C.mut, fontSize: 12.5 }}>A notification for you on days when a premium or renewal is due, with the customers' names. Works without internet. On a locked phone the details stay hidden (on iPhone, as set in Notifications › Show Previews).</Text>
      </Card>
      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '700' }}>Message preview</Text>
        <Text style={{ color: C.mut, fontSize: 12 }}>{next ? `Your next due policy (${fmtD(next.date)})` : 'Example — you have no premiums due in the next 60 days'}</Text>
        <View style={{ backgroundColor: '#DCF8C6', borderRadius: 12, borderTopLeftRadius: 2, padding: 12 }}><Text style={{ color: '#111', fontSize: 14, lineHeight: 20 }}>{templateText(sample, cust, st.profile)}</Text></View>
      </Card>
      <Note>Reminders go out at 9 am from the PolicyDesk WhatsApp number, on paid plans. Customers must have agreed to receive WhatsApp messages from you.</Note>
    </Screen>
  );
}
