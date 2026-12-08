import { router } from 'expo-router';
import React from 'react';
import { fmtD, inr } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { C, Card, Empty, Fab, Pill, Row, Screen } from '../src/ui/kit';

export default function Endorsements() {
  const st = useStore(); const list = [...st.endorsements].sort((a: any, b: any) => (b.date || '').localeCompare(a.date || ''));
  return (
    <>
      <Screen title="Endorsement management" sub={`${list.length} endorsements`}>
        {list.length ? <Card flush>{list.map((e: any, i: number) => { const p = st.byId('policies', e.policyId) || {}; return <Row key={e.id} icon="document-attach-outline" iconColor={C.vio} iconBg={C.vioT} title={`${e.type} · ${st.custName(p.customerId)}`} sub={`${p.policyNo || ''} · ${fmtD(e.date)}${e.premium ? ' · ' + inr(e.premium) : ''}`} right={<Pill text={e.status} tone={e.status === 'Approved' ? 'green' : e.status === 'Rejected' ? 'red' : 'blue'} />} onPress={() => router.push({ pathname: '/endorsement-form', params: { id: e.id } })} last={i === list.length - 1} />; })}</Card> : <Empty icon="document-attach-outline" title="No endorsements" msg="Changes to a policy (address, nominee, vehicle) are tracked here." />}
      </Screen>
      <Fab title="New endorsement" onPress={() => router.push('/endorsement-form')} />
    </>
  );
}
