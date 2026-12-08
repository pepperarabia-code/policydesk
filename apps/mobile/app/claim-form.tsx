import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { CLAIM_STATUS, num, today, uuid } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, Card, confirm, DateField, Field, Grid, Screen, Select, toast } from '../src/ui/kit';
import { policyOpts } from '../src/ui/parts';

export default function ClaimForm() {
  const { id, policy } = useLocalSearchParams<{ id?: string; policy?: string }>(); const st = useStore();
  const old = id ? st.byId('claims', id) : null;
  const [f, setF] = useState<any>(old || { policyId: policy || '', date: today(), status: 'Intimated' }); const [err, setErr] = useState<any>({});
  const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const save = async () => {
    const e: any = {}; if (!f.policyId) e.policyId = 'Select a policy'; if (!f.type) e.type = 'Required'; if (!num(f.claimed)) e.claimed = 'Required'; setErr(e); if (Object.keys(e).length) return;
    if (await st.save('claims', { ...f, id: f.id || uuid(), claimed: num(f.claimed), settled: num(f.settled) })) { toast('Claim saved'); router.back(); }
  };
  return (
    <Screen title={old ? 'Edit claim' : 'New claim'} footer={<Btn v="pri" style={{ flex: 1 }} icon="checkmark" title="Save claim" onPress={save} />}>
      <Card style={{ gap: 12 }}>
        <Select label="Policy" req value={f.policyId} options={policyOpts(st)} onChange={set('policyId')} error={err.policyId} />
        <View style={{ flexDirection: 'row', gap: 10 }}><DateField label="Claim date" req value={f.date} onChange={set('date')} /></View>
        <Select label="Claim type" req value={f.type} options={['Cashless', 'Reimbursement', 'Own damage', 'Third party', 'Theft', 'Death', 'Maturity', 'Survival benefit', 'Fire / property', 'Workmen injury', 'Other']} onChange={set('type')} error={err.type} />
        <Grid><Field label="Amount claimed (₹)" req value={f.claimed} onChangeText={set('claimed')} keyboardType="numeric" error={err.claimed} /><Field label="Amount settled (₹)" value={f.settled} onChangeText={set('settled')} keyboardType="numeric" /></Grid>
        <Field label="Insurer claim no." value={f.claimNo} onChangeText={set('claimNo')} />
        <Select label="Status" value={f.status} options={CLAIM_STATUS} onChange={set('status')} />
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline />
      </Card>
      {old ? <Btn v="dang" icon="trash-outline" title="Delete claim" onPress={() => confirm('Delete this claim?', 'This cannot be undone.', 'Delete', async () => { if (await st.remove('claims', old.id)) router.back(); })} /> : null}
    </Screen>
  );
}
