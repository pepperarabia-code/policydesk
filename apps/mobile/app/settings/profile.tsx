import { router } from 'expo-router';
import React, { useState } from 'react';
import { useStore } from '../../src/lib/store';
import { Btn, Card, Field, Screen, toast } from '../../src/ui/kit';

export default function Profile() {
  const st = useStore(); const p = st.profile || {};
  const [f, setF] = useState({ name: p.name || '', agency: p.agency || '', mobile: p.mobile || '', address: p.address || '', licence: p.licence || '' });
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Screen title="Edit profile" footer={<Btn v="pri" style={{ flex: 1 }} title="Save profile" onPress={async () => { if (!f.name.trim()) return; if (await st.saveProfile(f)) { toast('Saved'); router.back(); } }} />}>
      <Card style={{ gap: 12 }}>
        <Field label="Your name" req value={f.name} onChangeText={set('name')} />
        <Field label="Agency name" value={f.agency} onChangeText={set('agency')} />
        <Field label="Mobile" req value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" />
        <Field label="Office address" value={f.address} onChangeText={set('address')} />
        <Field label="Agent / licence code" value={f.licence} onChangeText={set('licence')} />
      </Card>
    </Screen>
  );
}
