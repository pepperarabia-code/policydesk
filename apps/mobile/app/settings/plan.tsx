import React from 'react';
import { Text } from 'react-native';
import { fmtD } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Card, KV, Note, Screen } from '../../src/ui/kit';

// Store-compliance note (App Store 3.1.1/3.1.3, Google Play payments policy):
// this screen shows account status only. Do NOT add prices, buy/upgrade buttons, or links/instructions
// pointing to the website payment page here or anywhere else in the app.
export default function Plan() {
  const st = useStore(); const pr = st.profile || {};
  const end = String(pr.planExpiresAt || '').slice(0, 10);
  const status = pr.status !== 'active' ? 'Paused' : st.active ? 'Active' : 'Ended';
  return (
    <Screen title="My account" sub={pr.email}>
      <Card style={{ gap: 2 }}>
        <Text style={{ fontWeight: '700', fontSize: 18, marginBottom: 6 }}>{st.plan?.label || pr.plan}</Text>
        <KV k="Status" v={status} color={status === 'Active' ? C.pri : C.red} />
        <KV k={st.active ? 'Valid till' : 'Ended on'} v={fmtD(end)} />
        <KV k="AI scans this month" v={`${st.usage?.scans || 0} of ${st.plan?.scans_per_month ?? 0}`} />
        <KV k="WhatsApp reminders this month" v={`${st.usage?.whatsapp || 0} of ${st.plan?.whatsapp_per_month ?? 0}`} />
      </Card>
      {!st.active ? <Note warn>Adding and editing records is paused for this account. You can still view, search and export all your data.</Note> : null}
      <Btn icon="refresh" title={st.loading ? 'Refreshing…' : 'Refresh account status'} onPress={() => st.load()} />
    </Screen>
  );
}
