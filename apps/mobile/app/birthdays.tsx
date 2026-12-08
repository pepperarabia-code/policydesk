import { router } from 'expo-router';
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { daysTo, fmtDS, upcomingDate, waLink } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, Empty, Icon, Screen } from '../src/ui/kit';

export default function Birthdays() {
  const st = useStore(); const ev: any[] = [];
  st.customers.forEach((c: any) => [['dob', 'Birthday'], ['anniversary', 'Anniversary']].forEach(([k, lab]) => { if (c[k]) { const d = upcomingDate(c[k].slice(5)); const n = daysTo(d)!; if (n <= 30) ev.push({ c, lab, d, n }); } }));
  ev.sort((a, b) => a.n - b.n);
  return (
    <Screen title="Birthdays & anniversaries" sub="Next 30 days">
      {ev.length ? ev.map((e, i) => (
        <Card key={i} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name={e.lab === 'Birthday' ? 'gift-outline' : 'heart-outline'} color={e.lab === 'Birthday' ? '#BE185D' : C.vio} bg={e.lab === 'Birthday' ? '#FDECF4' : C.vioT} />
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', fontSize: 15 }}>{e.c.name}</Text><Text style={{ color: C.mut, fontSize: 12.5 }}>{e.lab} · {fmtDS(e.d)} · {e.n === 0 ? 'Today' : `in ${e.n} day${e.n === 1 ? '' : 's'}`}</Text></View></View>
          <View style={{ flexDirection: 'row', gap: 8 }}><Btn small v="wa" style={{ flex: 1 }} icon="logo-whatsapp" title="Send wish" onPress={() => Linking.openURL(waLink(e.c.mobile, `Dear ${e.c.name}, wishing you a very happy ${e.lab.toLowerCase()}! — ${st.profile?.name}`))} /><Btn small style={{ flex: 1 }} icon="image-outline" title="Make poster" onPress={() => router.push({ pathname: '/poster', params: { t: e.lab === 'Birthday' ? 'birthday' : 'anniversary', to: e.c.name } })} /></View>
        </Card>)) : <Empty icon="gift-outline" title="No birthdays or anniversaries soon" msg="Add dates of birth and anniversaries to customers to see them here." />}
    </Screen>
  );
}
