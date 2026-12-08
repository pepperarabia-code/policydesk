import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { commissionOf, inr, num } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, KV, Pill, Screen } from '../src/ui/kit';

export default function SubAccounting() {
  const st = useStore();
  const rows = [{ id: 'self', name: 'Self' }, ...st.subAgents].map((a: any) => { const ps = st.policies.filter((x: any) => (x.subAgentId || 'self') === a.id); const r = ps.reduce((acc: any, x: any) => { const c = commissionOf(x); acc.prem += num(x.total); acc.comm += c.comm; acc.sub += c.sub; return acc; }, { prem: 0, comm: 0, sub: 0 }); return { ...a, n: ps.length, ...r }; });
  return (
    <Screen title="Sub-agent accounting" sub="Business and payouts by agent">
      {rows.map((r: any) => (
        <Card key={r.id} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontWeight: '700', fontSize: 15 }}>{r.name}</Text><Pill text={`${r.n} policies`} /></View>
          <KV k="Premium booked" v={inr(r.prem)} /><KV k="Commission earned" v={inr(r.comm)} />
          {r.id !== 'self' ? <><KV k={`Payout to ${r.name.split(' ')[0]}`} v={inr(r.sub)} color={C.pri} /><KV k="You keep" v={inr(r.comm - r.sub)} last /></> : null}
        </Card>
      ))}
      <Btn icon="people-outline" title="Manage sub-agents" onPress={() => router.push('/settings/sub-agents')} />
    </Screen>
  );
}
