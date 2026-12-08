import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useStore } from '../../src/lib/store';
import { C, Card, Chips, Empty, Fab, Row, Screen, Search } from '../../src/ui/kit';

export default function Customers() {
  const st = useStore(); const [f, setF] = useState('all'); const [q, setQ] = useState('');
  const list = useMemo(() => st.customers.filter((c: any) => f === 'all' || c.type === f).filter((c: any) => !q || [c.name, c.mobile, c.email, c.city].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a: any, b: any) => a.name.localeCompare(b.name)), [st.customers, f, q]);
  const count = (id: string) => st.policies.filter((p: any) => p.customerId === id && !p.renewedTo).length;
  return (
    <>
      <Screen title="Customers" sub={`${st.customers.length} total`}>
        <Search value={q} onChangeText={setQ} placeholder="Name, mobile, email or city" />
        <Chips value={f} onChange={setF} items={[['all', 'All', st.customers.length], ['ind', 'Individual', st.customers.filter((c: any) => c.type === 'ind').length], ['corp', 'Corporate', st.customers.filter((c: any) => c.type === 'corp').length]]} />
        {list.length ? <Card flush>{list.map((c: any, i: number) => <Row key={c.id} icon={c.type === 'corp' ? 'business-outline' : 'person-outline'} iconColor={c.type === 'corp' ? C.vio : C.pri} iconBg={c.type === 'corp' ? C.vioT : C.tint} title={c.name} sub={`${c.mobile || ''}${c.city ? ' · ' + c.city : ''} · ${count(c.id)} policies`} onPress={() => router.push(`/customers/${c.id}`)} last={i === list.length - 1} />)}</Card> : <Empty icon="people-outline" title="No customers found" msg={q ? 'Try a different search.' : 'Add your first customer.'} />}
      </Screen>
      <Fab title="Add customer" onPress={() => router.push('/customer-form')} />
    </>
  );
}
