import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { daysTo, fmtD } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { C, Empty, KV, Screen, Search, s } from '../src/ui/kit';
import { StatusPill } from '../src/ui/parts';

export default function Vehicles() {
  const st = useStore(); const [q, setQ] = useState('');
  const norm = (v: string) => String(v || '').toLowerCase().replace(/\s+/g, '');
  const list = st.policies.filter((x: any) => x.cat === 'motor' && !x.renewedTo).filter((x: any) => !q || norm([x.motor?.vehicleNo, st.custName(x.customerId), x.motor?.make].join(' ')).includes(norm(q)));
  return (
    <Screen title="Vehicle documents" sub={`${list.length} vehicles`}>
      <Search value={q} onChangeText={setQ} placeholder="e.g. MH 12 AB 4521" />
      {list.length ? list.map((x: any) => { const c = st.byId('customers', x.customerId) || {}; const m = x.motor || {}; const dl = c.dlExpiry ? daysTo(c.dlExpiry) : null; return (
        <Pressable key={x.id} onPress={() => router.push(`/policies/${x.id}`)} style={[s.card, { gap: 4 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontSize: 17, fontWeight: '800', letterSpacing: 0.5 }}>{m.vehicleNo || '—'}</Text><StatusPill p={x} /></View>
          <Text style={{ color: C.mut, fontSize: 12.5 }}>{c.name} · {m.make || m.vtype || ''}</Text>
          <KV k="Insurance valid till" v={fmtD(x.end)} /><KV k="Driving licence" v={c.dlExpiry ? fmtD(c.dlExpiry) : ''} color={dl != null && dl < 30 ? C.red : undefined} /><KV k="Documents" v={[...new Set([...(c.kyc || []), ...st.documents.filter((d: any) => d.policyId === x.id || d.customerId === c.id).map((d: any) => d.kind)].filter((k: string) => /RC|Licence|Policy/i.test(k)))].join(', ') || 'None uploaded'} last />
        </Pressable>); }) : <Empty icon="car-outline" title="No vehicles" msg="Motor policies show up here." />}
    </Screen>
  );
}
