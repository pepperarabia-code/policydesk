import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { CATS, CAT_KEYS, isExpired, polStatus } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Card, Chips, Empty, Fab, Screen, Search } from '../../src/ui/kit';
import { CatSheet, PolicyRow } from '../../src/ui/parts';

export default function Policies() {
  const prm = useLocalSearchParams<{ f?: string }>(); const st = useStore();
  const [f, setF] = useState(prm.f || 'all'); const [c, setC] = useState('all'); const [q, setQ] = useState(''); const [sheet, setSheet] = useState(false);
  const list = useMemo(() => {
    let l = st.policies.filter((x: any) => (f === 'all' ? true : !x.renewedTo)).filter((x: any) => c === 'all' || x.cat === c);
    if (f === 'expired') l = l.filter(isExpired); else if (f === 'active') l = l.filter((x: any) => !isExpired(x) && !['Matured', 'Surrendered', 'Renewed'].includes(polStatus(x)));
    if (q) l = l.filter((x: any) => [x.policyNo, x.insurer, x.plan, st.custName(x.customerId), x.motor?.vehicleNo].join(' ').toLowerCase().includes(q.toLowerCase()));
    return l.sort((a: any, b: any) => (a.end || '').localeCompare(b.end || ''));
  }, [st.policies, f, c, q]);
  return (
    <>
      <Screen title={f === 'expired' ? 'Expired & lapsed' : 'All policies'} sub={`${list.length} shown`}>
        <Search value={q} onChangeText={setQ} placeholder="Policy no., client, insurer or vehicle" />
        <Chips value={f} onChange={setF} items={[['all', 'All'], ['active', 'Active'], ['expired', 'Expired / lapsed']]} />
        <Chips value={c} onChange={setC} items={[['all', 'All lines'], ...CAT_KEYS.map((k) => [k, CATS[k].short, st.policies.filter((x: any) => x.cat === k).length])]} />
        {list.length ? <Card flush>{list.map((p: any, i: number) => <PolicyRow key={p.id} p={p} last={i === list.length - 1} />)}</Card> : <Empty icon="shield-outline" title="No policies here" msg={f === 'expired' ? 'Nothing has expired.' : 'Add or scan a policy to get started.'} />}
      </Screen>
      <Fab title="Add policy" onPress={() => setSheet(true)} />
      <CatSheet visible={sheet} mode="add" onClose={() => setSheet(false)} onPick={(cat: string) => router.push({ pathname: '/policy-form', params: { cat } })} />
    </>
  );
}
