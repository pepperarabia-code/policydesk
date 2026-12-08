import React, { useState } from 'react';
import { View } from 'react-native';
import { CATS, CAT_KEYS } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, Card, Chips, Empty, Screen, toast } from '../../src/ui/kit';
import { isOpen, LeadRow } from '../../src/ui/leadrow';

export default function Pool() {
  const st = useStore(); const [k, setK] = useState('all');
  const pool = st.leads.filter((l: any) => isOpen(l) && (!l.subAgentId || l.subAgentId === 'pool')); const list = pool.filter((l: any) => k === 'all' || l.cat === k);
  return (
    <Screen title="Unassigned leads" sub={`${pool.length} waiting for an agent`}>
      <Chips value={k} onChange={setK} items={[['all', 'All', pool.length], ...CAT_KEYS.map((c) => [c, CATS[c].short, pool.filter((l: any) => l.cat === c).length])]} />
      {list.length ? list.map((l: any) => (
        <Card key={l.id} style={{ gap: 8 }}><LeadRow l={l} last />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{st.agentOpts().slice(0, 3).map(([id, n]: any) => <Btn key={id} small style={{ flexGrow: 1 }} title={'Give to ' + n.split(' (')[0]} onPress={async () => { if (await st.save('leads', { ...l, subAgentId: id })) toast('Assigned'); }} />)}</View>
        </Card>)) : <Empty icon="people-outline" title="No unassigned leads" msg="All leads are assigned. New unassigned leads will appear here." />}
    </Screen>
  );
}
