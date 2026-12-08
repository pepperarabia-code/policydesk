import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { addDays, addMonths, CATS, CAT_KEYS, commissionOf, inr, num, today } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { C, Card, Chips, Empty, Row, Screen } from '../src/ui/kit';

const fyStart = () => { const t = today(); const y = +t.slice(0, 4), m = +t.slice(5, 7); return `${m >= 4 ? y : y - 1}-04-01`; };
export default function Commission() {
  const st = useStore(); const [k, setK] = useState('fy'); const t = today(); const m1 = t.slice(0, 8) + '01';
  const from = k === 'month' ? m1 : k === 'last' ? addMonths(m1, -1) : k === 'fy' ? fyStart() : '0000';
  const to = k === 'last' ? addDays(m1, -1) : '9999';
  const list = st.policies.filter((x: any) => (x.bookingDate || x.start) >= from && (x.bookingDate || x.start) <= to);
  const tot = list.reduce((a: any, x: any) => { const c = commissionOf(x); a.c += c.comm; a.s += c.sub; a.n += num(x.net); return a; }, { c: 0, s: 0, n: 0 });
  const byCat = CAT_KEYS.map((c) => ({ c, v: list.filter((x: any) => x.cat === c).reduce((s: number, x: any) => s + commissionOf(x).comm, 0) })); const mx = Math.max(1, ...byCat.map((b) => b.v));
  return (
    <Screen title="Commission report" sub="Based on commission % per policy">
      <Chips value={k} onChange={setK} items={[['month', 'This month'], ['last', 'Last month'], ['fy', 'This FY'], ['all', 'All time']]} />
      <View style={{ backgroundColor: C.pri, borderRadius: 18, padding: 16, gap: 4 }}><Text style={{ color: C.onPri, fontSize: 12 }}>Total commission · {list.length} policies</Text><Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{inr(tot.c)}</Text><Text style={{ color: C.onPri, fontSize: 12 }}>Your share {inr(tot.c - tot.s)} · sub-agents {inr(tot.s)} · net premium {inr(tot.n)}</Text></View>
      <Card style={{ gap: 10 }}><Text style={{ fontWeight: '700' }}>By line of business</Text>{byCat.map((b) => <View key={b.c}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{CATS[b.c].short}</Text><Text style={{ fontWeight: '700' }}>{inr(b.v)}</Text></View><View style={{ height: 8, borderRadius: 4, backgroundColor: C.soft, marginTop: 4 }}><View style={{ height: 8, borderRadius: 4, backgroundColor: C.pri, width: `${(b.v / mx) * 100}%` as any }} /></View></View>)}</Card>
      {list.length ? <Card flush>{[...list].sort((a: any, b: any) => commissionOf(b).comm - commissionOf(a).comm).map((x: any, i: number) => <Row key={x.id} title={st.custName(x.customerId)} sub={`${CATS[x.cat as keyof typeof CATS].short} · ${num(x.commPct)}% of ${inr(x.net)}`} right={<Text style={{ fontWeight: '700' }}>{inr(commissionOf(x).comm)}</Text>} onPress={() => router.push(`/policies/${x.id}`)} last={i === list.length - 1} />)}</Card> : <Empty title="No policies in this period" msg="Commission is counted by booking date." />}
    </Screen>
  );
}
