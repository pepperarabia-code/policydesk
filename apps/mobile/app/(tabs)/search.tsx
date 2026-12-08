import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { digits } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { C, Card, Empty, Pill, Row, Screen, s } from '../../src/ui/kit';
import { PolicyRow } from '../../src/ui/parts';

const BY = [['name', 'Client name', 'person-outline'], ['mobile', 'Mobile number', 'call-outline'], ['policy', 'Policy no.', 'document-outline'], ['vehicle', 'Vehicle number', 'car-outline']];
export default function SearchTab() {
  const st = useStore(); const [by, setBy] = useState('name'); const [q, setQ] = useState('');
  const norm = (v: any) => String(v || '').toLowerCase().replace(/\s+/g, '');
  const res = useMemo(() => {
    if (q.trim().length < 3) return null;
    if (by === 'name' || by === 'mobile') return st.customers.filter((c: any) => (by === 'name' ? norm(c.name).includes(norm(q)) : digits(c.mobile + ' ' + (c.alt || '')).includes(digits(q)))).map((c: any) => ({ c, ps: st.policies.filter((p: any) => p.customerId === c.id && !p.renewedTo) }));
    return st.policies.filter((p: any) => (by === 'policy' ? norm(p.policyNo) : norm(p.motor?.vehicleNo)).includes(norm(q))).map((p: any) => ({ c: st.byId('customers', p.customerId) || { name: 'Unknown' }, ps: [p] }));
  }, [q, by, st.customers, st.policies]);
  return (
    <Screen back={false} title="Search policy">
      <View style={{ backgroundColor: C.pri, borderRadius: 18, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' }}><Ionicons name="shield-checkmark-outline" size={26} color="#fff" /><View><Text style={{ color: '#fff', fontWeight: '700', fontSize: 18 }}>Search policies</Text><Text style={{ color: C.onPri, fontSize: 12.5 }}>Instant lookup across all lines of insurance</Text></View></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{BY.map(([k, l, i]) => <Pressable key={k} onPress={() => { setBy(k); setQ(''); }} style={[s.chip, { flexDirection: 'row', alignItems: 'center', gap: 6 }, by === k && { backgroundColor: C.pri, borderColor: C.pri }]}><Ionicons name={i as any} size={16} color={by === k ? '#fff' : C.mut} /><Text style={{ color: by === k ? '#fff' : C.mut, fontWeight: '600' }}>{l}</Text></Pressable>)}</ScrollView>
      <TextInput value={q} onChangeText={setQ} autoFocus={false} placeholder={{ name: 'Client, family or company name', mobile: 'Mobile number', policy: 'Policy number', vehicle: 'e.g. MH12AB4521' }[by]} placeholderTextColor="#8A9893" keyboardType={by === 'mobile' ? 'phone-pad' : 'default'} autoCapitalize={by === 'vehicle' || by === 'policy' ? 'characters' : 'words'} style={s.input} />
      {!res ? <Card><Empty icon="search-outline" title="Find any policy instantly" msg="Pick a search type above and type at least 3 characters." /></Card>
        : res.length ? res.map((r: any, i: number) => <Card key={i} flush><Row icon="person-outline" title={r.c.name} sub={r.c.mobile} onPress={() => r.c.id && router.push(`/customers/${r.c.id}`)} />{r.ps.map((p: any, j: number) => <PolicyRow key={p.id} p={p} last={j === r.ps.length - 1} />)}</Card>)
          : <Card><Empty icon="search-outline" title="No match" msg="Check the spelling or try another search type." /></Card>}
      {res ? <Pill text={`${res.length} results`} /> : null}
    </Screen>
  );
}
