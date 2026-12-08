import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AlertPref, getAlertPref, setAlerts } from '../../src/lib/alerts';
import { Cat, dueItems, initials, isExpired } from '../../src/lib/domain';
import { pickAndScan, scanToPrefill } from '../../src/lib/scan';
import { useStore } from '../../src/lib/store';
import { Acc, Btn, C, Card, Grid, H2, Icon, New, Pill, Row, Stat, Tile } from '../../src/ui/kit';
import { Busy, CatSheet } from '../../src/ui/parts';

export default function Home() {
  const st = useStore(); const pr = st.profile || {};
  const [sheet, setSheet] = useState<'' | 'add' | 'scan'>(''); const [busy, setBusy] = useState(false);
  const due = dueItems(st.policies, 30).length, exp = st.policies.filter(isExpired).length;
  const [alerts, setAlertPref] = useState<AlertPref | 'loading'>('loading');
  useEffect(() => { getAlertPref().then(setAlertPref); }, []);
  const daysLeft = Math.ceil((new Date(pr.planExpiresAt).getTime() - Date.now()) / 864e5);
  const onPick = async (cat: Cat) => {
    if (sheet === 'add') { router.push({ pathname: '/policy-form', params: { cat } }); return; }
    const r = await pickAndScan(st, cat, 'policy', setBusy); if (!r) return;
    st.setDraft({ ...scanToPrefill(st, cat, r), scanned: true }); router.push({ pathname: '/policy-form', params: { cat, draft: '1' } });
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.pri }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
        <Pressable onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.amb, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {pr.photo ? <Image source={{ uri: pr.photo }} style={{ width: 44, height: 44 }} /> : <Text style={{ fontWeight: '800', color: C.ink }}>{initials(pr.name)}</Text>}
        </Pressable>
        <View style={{ flex: 1 }}><Text style={{ color: C.onPri, fontSize: 12.5 }}>Welcome back,</Text><Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{pr.name}</Text></View>
        <Pressable onPress={() => router.push('/renewals')} accessibilityLabel="Due reminders" style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.priD, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="notifications-outline" size={22} color="#fff" /></Pressable>
      </View>
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={st.loading} onRefresh={st.load} />}>
        {(!st.active || daysLeft <= 7) ? (
          <Pressable onPress={() => router.push('/settings/plan')} style={{ backgroundColor: st.active ? C.ambT : C.redT, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="star" size={20} color={st.active ? C.ambInk : C.red} />
            <Text style={{ flex: 1, color: st.active ? C.ambInk : C.red, fontWeight: '600' }}>{!st.active ? 'Account inactive — adding records is paused' : pr.plan === 'trial' ? `Free trial: ${Math.max(0, daysLeft)} days left` : `Plan ends in ${daysLeft} days`}</Text>
            <Ionicons name="chevron-forward" size={18} color={C.mut} />
          </Pressable>
        ) : null}
        {st.offline || st.pending ? (
          <Pressable onPress={async () => { await st.flush(); await st.load(); }} accessibilityLabel="Sync now" style={{ backgroundColor: C.blueT, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name={st.offline ? 'cloud-offline-outline' : 'sync-outline'} size={20} color={C.blue} />
            <Text style={{ flex: 1, color: C.blue, fontWeight: '600' }}>{st.offline ? 'Offline — showing the copy on this phone.' : 'Syncing…'}{st.pending ? ` ${st.pending} change${st.pending > 1 ? 's' : ''} waiting to upload.` : ''}</Text>
            <Text style={{ color: C.blue, fontWeight: '700' }}>Retry</Text>
          </Pressable>
        ) : null}
        {alerts === null && due > 0 ? (
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="alarm-outline" />
              <Text style={{ flex: 1, color: C.ink }}>Get a 9 am alert on this phone when a premium or renewal is due?</Text></View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn style={{ flex: 1 }} title="Not now" onPress={async () => { await setAlerts(false); setAlertPref('off'); }} />
              <Btn v="pri" style={{ flex: 1 }} title="Turn on" onPress={async () => { setAlertPref((await setAlerts(true)) ? 'on' : 'off'); }} />
            </View>
          </Card>
        ) : null}
        {st.announcements.map((a: any) => <Card key={a.id} style={{ backgroundColor: C.blueT, borderColor: 'transparent', gap: 4 }}><Text style={{ fontWeight: '700', color: C.blue }}>{a.title}</Text>{a.body ? <Text style={{ color: C.ink }}>{a.body}</Text> : null}</Card>)}
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="sparkles-outline" color={C.ambInk} bg={C.ambT} />
            <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>Policy with AI</Text><Pill text={`${st.usage?.scans || 0}/${st.plan?.scans_per_month ?? 0} scans`} tone="green" /></View>
              <Text style={{ color: C.mut, fontSize: 13, marginTop: 4 }}>Upload a policy PDF or photo — AI fills in the customer and policy for you to check.</Text></View></View>
          <Btn v="pri" icon="cloud-upload-outline" title="Choose policy" onPress={() => setSheet('scan')} />
        </Card>
        <Grid cols={3}>
          <Tile icon="person-add-outline" label="Add customer" onPress={() => router.push('/customer-form')} />
          <Tile icon="shield-outline" label="Add policy" onPress={() => setSheet('add')} />
          <Tile icon="document-text-outline" label="Import Excel" badge={<New />} onPress={() => router.push('/import')} />
        </Grid>
        <H2>Business overview</H2>
        <Grid>
          <Stat icon="people-outline" n={st.customers.length} label="All customers" tone="green" onPress={() => router.push('/customers')} />
          <Stat icon="shield-checkmark-outline" n={st.policies.filter((p: any) => !p.renewedTo).length} label="All policies" pill="Active book" tone="green" onPress={() => router.push('/policies')} />
          <Stat icon="warning-outline" n={exp} label="Expired / lapsed" pill="Action needed" tone="amber" onPress={() => router.push({ pathname: '/policies', params: { f: 'expired' } })} />
          <Stat icon="calendar-outline" n={due} label="Due in 30 days" pill="Payment due" tone="red" onPress={() => router.push('/renewals')} />
        </Grid>
        <Card flush>
          <Row icon="calendar-outline" title="Upcoming renewals & due premium" sub="Follow up on upcoming installment dates" onPress={() => router.push('/renewals')} />
          <Row icon="document-text-outline" iconColor={C.blue} iconBg={C.blueT} title="Life insurance report" sub="Live, matured, holiday, paid-up & lapsed" onPress={() => router.push('/life-report')} last />
        </Card>
        <Acc title="Financial management"><Grid cols={3}>
          <Tile icon="bar-chart-outline" label="Commission report" onPress={() => router.push('/commission')} />
          <Tile icon="cash-outline" label="Payment outstanding" onPress={() => router.push('/outstanding')} />
          <Tile icon="business-outline" label="Sub-agent accounting" onPress={() => router.push('/sub-accounting')} /></Grid></Acc>
        <Acc title="Claim & endorsement"><Grid>
          <Tile icon="clipboard-outline" label="Claim management" onPress={() => router.push('/claims')} />
          <Tile icon="document-attach-outline" label="Endorsement management" onPress={() => router.push('/endorsements')} /></Grid></Acc>
        <Acc title="Tools & utilities"><Grid cols={3}>
          <Tile icon="gift-outline" label="Birthdays & anniversaries" onPress={() => router.push('/birthdays')} />
          <Tile icon="car-outline" label="Vehicle documents" onPress={() => router.push('/vehicles')} />
          <Tile icon="calculator-outline" label="Motor calculator" onPress={() => router.push('/calculator')} /></Grid></Acc>
      </ScrollView>
      <CatSheet visible={!!sheet} mode={sheet} onClose={() => setSheet(sheet === 'scan' || sheet === 'add' ? '' : '')} onPick={onPick} />
      <Busy visible={busy} />
    </SafeAreaView>
  );
}
