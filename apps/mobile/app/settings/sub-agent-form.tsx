import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { num, uuid } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, Card, confirm, Field, Screen, toast } from '../../src/ui/kit';

export default function SubAgentForm() {
  const { id } = useLocalSearchParams<{ id?: string }>(); const st = useStore(); const old = id ? st.byId('subAgents', id) : null;
  const [f, setF] = useState<any>(old || { share: '35' }); const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  return (
    <Screen title={old ? 'Edit sub-agent' : 'Add sub-agent'} footer={<Btn v="pri" style={{ flex: 1 }} title="Save" onPress={async () => { if (!f.name?.trim()) return; if (await st.save('subAgents', { ...f, id: f.id || uuid(), share: num(f.share) })) { toast('Saved'); router.back(); } }} />}>
      <Card style={{ gap: 12 }}>
        <Field label="Name" req value={f.name} onChangeText={set('name')} />
        <Field label="Mobile" value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" />
        <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
        <Field label="Commission share %" value={String(f.share ?? '')} onChangeText={set('share')} keyboardType="numeric" />
      </Card>
      {old ? <Btn v="dang" icon="trash-outline" title="Remove sub-agent" onPress={() => confirm('Remove sub-agent?', 'Their policies stay, marked as Self.', 'Remove', async () => { if (await st.remove('subAgents', old.id)) router.back(); })} /> : null}
    </Screen>
  );
}
