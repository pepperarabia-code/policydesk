import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { addDays, today } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Card, Chips, DateField, Empty, Fab, Screen } from '../../src/ui/kit';
import { isOpen, LeadRow } from '../../src/ui/leadrow';

export default function Queue() {
  const prm = useLocalSearchParams<{ k?: string }>(); const st = useStore(); const [k, setK] = useState(prm.k || 'today'); const [d, setD] = useState(today()); const t = today();
  const open = st.leads.filter((l: any) => isOpen(l) && l.followUp);
  const f: any = { today: (l: any) => l.followUp === t, tomorrow: (l: any) => l.followUp === addDays(t, 1), week: (l: any) => l.followUp > t && l.followUp <= addDays(t, 7), overdue: (l: any) => l.followUp < t, custom: (l: any) => l.followUp === d };
  const list = open.filter(f[k]).sort((a: any, b: any) => a.followUp.localeCompare(b.followUp));
  return (<>
    <Screen title={k === 'overdue' ? 'Overdue follow-ups' : 'Follow-up queue'} sub={`${list.length} leads`}>
      <Chips value={k} onChange={setK} items={[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Next 7 days'], ['overdue', 'Overdue', open.filter(f.overdue).length], ['custom', 'Pick date']]} />
      {k === 'custom' ? <DateField label="Date" value={d} onChange={setD} /> : null}
      {list.length ? <Card flush>{list.map((l: any, i: number) => <LeadRow key={l.id} l={l} last={i === list.length - 1} />)}</Card> : <Empty icon="calendar-outline" title="No follow-up leads found" msg="Try selecting a different filter." />}
    </Screen>
    <Fab title="Add lead" onPress={() => router.push('/lead-form')} />
  </>);
}
