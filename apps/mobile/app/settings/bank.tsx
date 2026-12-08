import { router } from 'expo-router';
import React, { useState } from 'react';
import { useStore } from '../../src/lib/store';
import { Btn, Card, Field, Note, Screen, toast } from '../../src/ui/kit';

export default function Bank() {
  const st = useStore(); const [f, setF] = useState<any>(st.profile?.bank || {}); const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  return (
    <Screen title="Bank details" sub="Payout account" footer={<Btn v="pri" style={{ flex: 1 }} title="Save" onPress={async () => { if (await st.saveProfile({ bank: f })) { toast('Saved'); router.back(); } }} />}>
      <Card style={{ gap: 12 }}>
        <Field label="Account holder" value={f.holder} onChangeText={set('holder')} />
        <Field label="Bank name" value={f.bankName} onChangeText={set('bankName')} />
        <Field label="IFSC" value={f.ifsc} onChangeText={set('ifsc')} autoCapitalize="characters" />
        <Field label="Account number — last 4 digits" value={f.last4} onChangeText={set('last4')} keyboardType="number-pad" maxLength={4} />
        <Field label="UPI ID" value={f.upi} onChangeText={set('upi')} autoCapitalize="none" />
      </Card>
      <Note>Only the last 4 digits of the account number are stored.</Note>
    </Screen>
  );
}
