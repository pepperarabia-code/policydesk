import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { addDays, CATS, CAT_KEYS, digits, LEAD_STATUS, today, uuid } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, Card, DateField, Field, Screen, Select, toast } from '../src/ui/kit';

export default function LeadForm() {
  const { id } = useLocalSearchParams<{ id?: string }>(); const st = useStore(); const old = id ? st.byId('leads', id) : null;
  const [f, setF] = useState<any>(old || { status: 'New', subAgentId: 'self', followUp: addDays(today(), 1), source: 'Referral', notes: [] }); const [err, setErr] = useState<any>({});
  const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const save = async () => {
    const e: any = {}; if (!f.name?.trim()) e.name = 'Required'; if (digits(f.mobile).length < 10) e.mobile = 'Enter a 10-digit mobile'; setErr(e); if (Object.keys(e).length) return;
    const rec = { ...f, id: f.id || uuid() }; if (!(await st.save('leads', rec))) return; toast('Lead saved');
    if (old) router.back(); else router.replace(`/leads/${rec.id}`);
  };
  return (
    <Screen title={old ? 'Edit lead' : 'Add new lead'} footer={<Btn v="pri" style={{ flex: 1 }} icon="checkmark" title="Save lead" onPress={save} />}>
      <Card style={{ gap: 12 }}>
        <Field label="Name" req value={f.name} onChangeText={set('name')} error={err.name} />
        <Field label="Mobile number" req value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" error={err.mobile} />
        <Select label="Insurance type" value={f.cat} options={CAT_KEYS.map((k) => [k, CATS[k].short])} onChange={set('cat')} />
        <Select label="Source" value={f.source} options={['Referral', 'Walk-in', 'Cold call', 'Facebook', 'Instagram', 'Website', 'Existing client', 'Other']} onChange={set('source')} />
        <Field label="Requirement" value={f.need} onChangeText={set('need')} placeholder="e.g. Family floater, budget ₹25k" />
        <Select label="Status" value={f.status} options={LEAD_STATUS} onChange={set('status')} />
        <DateField label="Next follow-up" value={f.followUp} onChange={set('followUp')} />
        <Select label="Assigned to" value={f.subAgentId || 'pool'} options={[['pool', 'Unassigned (pool)'], ...st.agentOpts()]} onChange={set('subAgentId')} />
      </Card>
    </Screen>
  );
}
