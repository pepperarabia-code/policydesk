import { router } from 'expo-router';
import React, { useState } from 'react';
import { fmtD, inr } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Card, Chips, Empty, Fab, Pill, Row, Screen } from '../src/ui/kit';

const tone = (s: string) => (s === 'Settled' || s === 'Approved' ? 'green' : s === 'Rejected' ? 'red' : 'amber');
export default function Claims() {
  const st = useStore(); const [k, setK] = useState('all');
  const open = st.claims.filter((c: any) => !['Settled', 'Rejected'].includes(c.status));
  const list = st.claims.filter((c: any) => k === 'all' || (k === 'open' ? !['Settled', 'Rejected'].includes(c.status) : c.status === k)).sort((a: any, b: any) => (b.date || '').localeCompare(a.date || ''));
  return (
    <>
      <Screen title="Claim management" sub={`${open.length} open · ${inr(open.reduce((s: number, c: any) => s + (c.claimed || 0), 0))} claimed`}>
        <Chips value={k} onChange={setK} items={[['all', 'All', st.claims.length], ['open', 'Open', open.length], ['Settled', 'Settled'], ['Rejected', 'Rejected']]} />
        {list.length ? <Card flush>{list.map((c: any, i: number) => { const p = st.byId('policies', c.policyId) || {}; return <Row key={c.id} icon="clipboard-outline" title={`${st.custName(p.customerId)} · ${inr(c.claimed)}`} sub={`${c.type} · ${p.policyNo || ''} · ${fmtD(c.date)}`} sub2={c.settled ? 'Settled ' + inr(c.settled) : ''} right={<Pill text={c.status} tone={tone(c.status)} />} onPress={() => router.push({ pathname: '/claim-form', params: { id: c.id } })} last={i === list.length - 1} />; })}</Card> : <Empty icon="clipboard-outline" title="No claims" msg="Claims you register appear here with their status." />}
      </Screen>
      <Fab title="New claim" onPress={() => router.push('/claim-form')} />
    </>
  );
}
