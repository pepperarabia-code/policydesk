import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { fmtDS, upcomingDate } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Chips, H2, Screen, Search } from '../../src/ui/kit';
import { Poster, POSTERS } from '../../src/ui/poster';

export default function Posts() {
  const st = useStore(); const [k, setK] = useState('All'); const [q, setQ] = useState(''); const { width } = useWindowDimensions(); const w = Math.min(220, (Math.min(width, 520) - 44) / 2);
  const all = [...POSTERS, ...st.posterTemplates.map((p: any) => ({ id: p.id, cat: p.cat, name: p.name, head: p.head, msg: p.msg, date: p.date_mmdd, color: p.color, custom: true }))];
  const list = all.filter((t: any) => (k === 'All' || t.cat === k) && (!q || (t.name + ' ' + t.head).toLowerCase().includes(q.toLowerCase())));
  const groups = [['Festivals', 'Upcoming festivals'], ['Greetings', 'Daily greetings'], ['Insurance tips', 'Insurance tips']];
  return (
    <Screen back={false} title="Marketing posters">
      <View style={{ backgroundColor: C.pri, borderRadius: 18, padding: 16, gap: 4 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 17 }}>Ready for {st.profile?.name}</Text><Text style={{ color: C.onPri, fontSize: 12.5 }}>Every poster adds your photo, name and number.</Text><Btn small title="Edit branding" style={{ alignSelf: 'flex-start', marginTop: 6 }} onPress={() => router.push('/settings/branding')} /></View>
      <Search value={q} onChangeText={setQ} placeholder="Search festivals, greetings, tips" />
      <Chips value={k} onChange={setK} items={[['All', 'All', all.length], ...groups.map(([c]) => [c, c, all.filter((t: any) => t.cat === c).length])]} />
      {groups.map(([cat, title]) => { let g = list.filter((t: any) => t.cat === cat); if (cat === 'Festivals') g = g.map((t: any) => ({ ...t, when: t.date ? upcomingDate(t.date) : '9999' })).sort((a: any, b: any) => a.when.localeCompare(b.when)); if (!g.length) return null; return (
        <View key={cat} style={{ gap: 10 }}>
          <H2>{title}</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{g.map((t: any) => (
            <Pressable key={t.id} onPress={() => router.push({ pathname: '/poster', params: { t: t.id } })} style={{ width: w, gap: 6 }}>
              <View style={{ borderRadius: 12, overflow: 'hidden' }} pointerEvents="none"><Poster t={t} head={t.head} msg={t.msg} profile={st.profile} width={w} /></View>
              {t.when && t.when !== '9999' ? <Text style={{ color: C.red, fontWeight: '700', fontSize: 12 }}>{fmtDS(t.when)}</Text> : null}
              <Text style={{ fontWeight: '600' }}>{t.name}</Text>
            </Pressable>))}</View>
        </View>); })}
    </Screen>
  );
}
