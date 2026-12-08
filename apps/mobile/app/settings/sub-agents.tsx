import { router } from 'expo-router';
import React from 'react';
import { useStore } from '../../src/lib/store';
import { C, Card, Empty, Fab, Row, Screen } from '../../src/ui/kit';

export default function SubAgents() {
  const st = useStore();
  return (<>
    <Screen title="Sub-agents" sub={`${st.subAgents.length} sub-agents`}>
      {st.subAgents.length ? <Card flush>{st.subAgents.map((a: any, i: number) => <Row key={a.id} icon="person-outline" iconColor={C.blue} iconBg={C.blueT} title={a.name} sub={`${a.mobile || ''} · ${a.share}% share · ${st.policies.filter((p: any) => p.subAgentId === a.id).length} policies`} onPress={() => router.push({ pathname: '/settings/sub-agent-form', params: { id: a.id } })} last={i === st.subAgents.length - 1} />)}</Card> : <Empty icon="people-outline" title="No sub-agents yet" msg="Add the agents who work under you and set their commission share." />}
    </Screen>
    <Fab title="Add sub-agent" onPress={() => router.push('/settings/sub-agent-form')} />
  </>);
}
