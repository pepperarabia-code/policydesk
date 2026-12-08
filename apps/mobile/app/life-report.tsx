import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { fmtD, inr, lifeStatus, nextDue, num } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { C, Card, Chips, Empty, Grid, Row, Screen, Search } from '../src/ui/kit';

const TABS = ['Live', 'Upcoming Matured', 'Matured', 'Lapsed', 'Holiday', 'Paid-up'];
export default function LifeReport() {
  const st = useStore(); const [k, setK] = useState('Live'); const [q, setQ] = useState('');
  const life = st.policies.filter((x: any) => x.cat === 'life');
  const list = life.filter((x: any) => lifeStatus(x) === k).filter((x: any) => !q || [st.custName(x.customerId), x.policyNo, x.plan].join(' ').toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen title="Life insurance report" sub="Portfolio & status reports">
      <Chips value={k} onChange={setK} items={TABS.map((t) => [t, t, life.filter((x: any) => lifeStatus(x) === t).length])} />
      <Search value={q} onChangeText={setQ} placeholder="Customer, family or company name" />
      {list.length ? <>
        <Grid><Card><Text style={{ color: C.mut, fontSize: 12 }}>Policies</Text><Text style={{ fontSize: 22, fontWeight: '800' }}>{list.length}</Text></Card><Card><Text style={{ color: C.mut, fontSize: 12 }}>Sum assured</Text><Text style={{ fontSize: 22, fontWeight: '800' }}>{inr(list.reduce((s: number, x: any) => s + num(x.sumAssured), 0))}</Text></Card></Grid>
        <Card flush>{list.map((x: any, i: number) => <Row key={x.id} title={st.custName(x.customerId)} sub={`${x.plan || 'Life policy'} · ${x.insurer || ''} · ${x.policyNo || ''}`} sub2={k.includes('Matured') ? 'Maturity ' + fmtD(x.maturity || x.end) : nextDue(x) ? 'Next due ' + fmtD(nextDue(x)) : 'All premiums paid'} sub2Color={C.mut} onPress={() => router.push(`/policies/${x.id}`)} last={i === list.length - 1} />)}</Card>
      </> : <Empty icon="folder-open-outline" title={`No ${k.toLowerCase()} policies`} msg="No records found matching current criteria." />}
    </Screen>
  );
}
