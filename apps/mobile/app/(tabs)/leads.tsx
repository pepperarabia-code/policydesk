import { router } from 'expo-router';
import React from 'react';
import { today } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Card, Grid, H2, Row, Screen, Stat } from '../../src/ui/kit';

const leadOpen = (l: any) => !['Converted', 'Lost'].includes(l.status);
export default function Leads() {
  const st = useStore(); const L = st.leads; const t = today();
  const go = (path: string, params: any = {}) => router.push({ pathname: path as any, params });
  return (
    <Screen back={false} title="Leads">
      <H2>Key metrics</H2>
      <Grid>
        <Stat icon="people-outline" n={L.length} label="Total leads" tone="blue" onPress={() => go('/leads/list')} />
        <Stat icon="flash-outline" n={L.filter((l: any) => l.status === 'New').length} label="New leads" pill="New" tone="green" onPress={() => go('/leads/list', { k: 'New' })} />
        <Stat icon="time-outline" n={L.filter((l: any) => leadOpen(l) && l.followUp && l.followUp <= t).length} label="Follow-ups" pill="Action due" tone="amber" onPress={() => go('/leads/queue')} />
        <Stat icon="person-add-outline" n={L.filter((l: any) => leadOpen(l) && (!l.subAgentId || l.subAgentId === 'pool')).length} label="Unassigned" pill="Needs agent" tone="violet" onPress={() => go('/leads/pool')} />
        <Stat icon="checkmark-circle-outline" n={L.filter((l: any) => l.status === 'Converted').length} label="Converted" tone="green" onPress={() => go('/leads/list', { k: 'Converted' })} />
        <Stat icon="close-circle-outline" n={L.filter((l: any) => l.status === 'Lost').length} label="Lost leads" tone="red" onPress={() => go('/leads/list', { k: 'Lost' })} />
      </Grid>
      <H2>Manage & actions</H2>
      <Btn v="pri" icon="add" title="Add new lead" onPress={() => go('/lead-form')} />
      <Card flush>
        <Row icon="list-outline" iconColor={C.blue} iconBg={C.blueT} title="View all leads" onPress={() => go('/leads/list')} />
        <Row icon="calendar-outline" iconColor={C.blue} iconBg={C.blueT} title="Follow-up queue" onPress={() => go('/leads/queue')} />
        <Row icon="person-add-outline" iconColor={C.blue} iconBg={C.blueT} title="Unassigned leads pool" onPress={() => go('/leads/pool')} />
        <Row icon="alert-circle-outline" iconColor={C.blue} iconBg={C.blueT} title="Overdue follow-up leads" onPress={() => go('/leads/queue', { k: 'overdue' })} last />
      </Card>
    </Screen>
  );
}
