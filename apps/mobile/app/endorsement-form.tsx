import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ENDO_STATUS, num, today, uuid } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, Card, confirm, DateField, Field, Screen, Select, toast } from '../src/ui/kit';
import { policyOpts } from '../src/ui/parts';

export default function EndorsementForm() {
  const { id, policy } = useLocalSearchParams<{ id?: string; policy?: string }>(); const st = useStore();
  const old = id ? st.byId('endorsements', id) : null;
  const [f, setF] = useState<any>(old || { policyId: policy || '', date: today(), status: 'Requested' }); const [err, setErr] = useState<any>({});
  const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const save = async () => {
    const e: any = {}; if (!f.policyId) e.policyId = 'Select a policy'; if (!f.type) e.type = 'Required'; setErr(e); if (Object.keys(e).length) return;
    if (await st.save('endorsements', { ...f, id: f.id || uuid(), premium: num(f.premium) })) { toast('Endorsement saved'); router.back(); }
  };
  return (
    <Screen title={old ? 'Edit endorsement' : 'New endorsement'} footer={<Btn v="pri" style={{ flex: 1 }} icon="checkmark" title="Save endorsement" onPress={save} />}>
      <Card style={{ gap: 12 }}>
        <Select label="Policy" req value={f.policyId} options={policyOpts(st)} onChange={set('policyId')} error={err.policyId} />
        <DateField label="Date" req value={f.date} onChange={set('date')} />
        <Select label="Type" req value={f.type} options={['Address change', 'Nominee change', 'Name correction', 'Vehicle transfer', 'Vehicle addition', 'Sum insured change', 'Member addition', 'Hypothecation', 'Other']} onChange={set('type')} error={err.type} />
        <Field label="Details" value={f.details} onChangeText={set('details')} multiline />
        <Field label="Extra premium (₹)" value={f.premium} onChangeText={set('premium')} keyboardType="numeric" />
        <Select label="Status" value={f.status} options={ENDO_STATUS} onChange={set('status')} />
      </Card>
      {old ? <Btn v="dang" icon="trash-outline" title="Delete" onPress={() => confirm('Delete this endorsement?', 'This cannot be undone.', 'Delete', async () => { if (await st.remove('endorsements', old.id)) router.back(); })} /> : null}
    </Screen>
  );
}
