import React, { useState } from 'react';
import { Text } from 'react-native';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, Field, Screen } from '../src/ui/kit';

export default function Onboard() {
  const st = useStore(); const p = st.profile || {};
  const [f, setF] = useState({ name: p.name || '', mobile: p.mobile || '', agency: p.agency || '' }); const [err, setErr] = useState<any>({});
  const go = async () => {
    const e: any = {}; if (!f.name.trim()) e.name = 'Required'; if (f.mobile.replace(/\D/g, '').length < 10) e.mobile = 'Enter a 10-digit mobile'; setErr(e); if (Object.keys(e).length) return;
    await st.saveProfile({ ...f, onboarded: true });
  };
  return (
    <Screen back={false} title="Set up your profile" sub="Shown on reminders and posters">
      <Card style={{ gap: 14 }}>
        <Field label="Your name" req value={f.name} onChangeText={(v: string) => setF({ ...f, name: v })} error={err.name} />
        <Field label="Mobile number" req value={f.mobile} onChangeText={(v: string) => setF({ ...f, mobile: v })} keyboardType="phone-pad" error={err.mobile} />
        <Field label="Agency name" value={f.agency} onChangeText={(v: string) => setF({ ...f, agency: v })} />
        <Btn v="pri" title="Start using PolicyDesk" onPress={go} />
      </Card>
      <Text style={{ color: C.mut, fontSize: 12.5 }}>Your clients' details are private to you. PolicyDesk staff can only see them if you turn on support access in Settings.</Text>
    </Screen>
  );
}
