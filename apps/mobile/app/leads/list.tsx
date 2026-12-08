import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { LEAD_STATUS } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Card, Chips, Empty, Fab, Screen } from '../../src/ui/kit';
import { LeadRow } from '../../src/ui/leadrow';

export default function LeadList() {
  const prm = useLocalSearchParams<{ k?: string }>(); const st = useStore(); const [k, setK] = useState(prm.k || 'All');
  const list = st.leads.filter((l: any) => k === 'All' || l.status === k).sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return (<>
    <Screen title="View all leads" sub={`${list.length} leads`}>
      <Chips value={k} onChange={setK} items={[['All', 'All', st.leads.length], ...LEAD_STATUS.map((s) => [s, s, st.leads.filter((l: any) => l.status === s).length])]} />
      {list.length ? <Card flush>{list.map((l: any, i: number) => <LeadRow key={l.id} l={l} last={i === list.length - 1} />)}</Card> : <Empty icon="people-outline" title="No leads found" msg="Try selecting a different filter." />}
    </Screen>
    <Fab title="Add lead" onPress={() => router.push('/lead-form')} />
  </>);
}
