import { router } from 'expo-router';
import React from 'react';
import { Image, Linking, Pressable, Switch, Text, View } from 'react-native';
import { fmtD, initials } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { supabase } from '../../src/lib/supabase';
import { Btn, C, Card, confirm, H2, New, Pill, Row, Screen } from '../../src/ui/kit';

export default function Settings() {
  const st = useStore(); const pr = st.profile || {};
  const delAccount = () => confirm('Delete your account?', 'This permanently deletes your account and every customer, policy, lead and claim. Export a backup first if you need one. This cannot be undone.', 'Delete forever', async () => {
    const { error } = await supabase.functions.invoke('delete-account', { body: {} }); if (error) { confirm('Could not delete', error.message, 'OK', () => {}, false); return; } await st.signOut();
  });
  return (
    <Screen back={false} title="Settings">
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: C.pri, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{pr.photo ? <Image source={{ uri: pr.photo }} style={{ width: 56, height: 56 }} /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{initials(pr.name)}</Text>}</View>
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', fontSize: 17 }}>{pr.name}</Text><Text style={{ color: C.mut, fontSize: 12.5 }}>{pr.email}</Text><Text style={{ color: C.mut, fontSize: 12.5 }}>{pr.agency}</Text></View>
        <Btn small title="Edit" onPress={() => router.push('/settings/profile')} />
      </Card>
      <Pressable onPress={() => router.push('/settings/plan')} style={{ backgroundColor: st.active ? C.ambT : C.redT, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Text style={{ fontWeight: '700' }}>{st.plan?.label || pr.plan} plan</Text><Pill text={st.active ? 'Active' : 'Ended'} tone={st.active ? 'green' : 'red'} /></View><Text style={{ color: C.mut, fontSize: 12.5 }}>{st.active ? 'Valid till' : 'Ended on'} {fmtD(String(pr.planExpiresAt || '').slice(0, 10))} · {st.usage?.scans || 0}/{st.plan?.scans_per_month ?? 0} AI scans</Text></View>
        <Text style={{ color: C.pri, fontWeight: '700' }}>Details ›</Text>
      </Pressable>
      <H2>Account & agency</H2>
      <Card flush>
        <Row icon="people-outline" iconColor={C.blue} iconBg={C.blueT} title="Sub-agents" sub={`${st.subAgents.length} sub-agents · payout shares`} onPress={() => router.push('/settings/sub-agents')} />
        <Row icon="business-outline" iconColor={C.blue} iconBg={C.blueT} title="Bank details" sub="Your commission payout account" onPress={() => router.push('/settings/bank')} />
        <Row icon="megaphone-outline" iconColor={C.vio} iconBg={C.vioT} title="Poster branding" sub="Photo, tagline and contact on posters" onPress={() => router.push('/settings/branding')} />
        <Row icon="logo-whatsapp" title="Reminder settings" sub="WhatsApp reminder timing" onPress={() => router.push('/settings/reminders')} />
        <Row icon="shield-outline" iconColor={C.ambInk} iconBg={C.ambT} title="Insurance companies" sub="Add companies to your dropdowns" onPress={() => router.push('/settings/insurers')} last />
      </Card>
      <H2>Data</H2>
      <Card flush>
        <Row icon="cloud-upload-outline" title="Import from Excel" sub="Clients and policies from any app" right={<New />} onPress={() => router.push('/import')} />
        <Row icon="download-outline" iconColor={C.mut} iconBg={C.soft} title="Export backup" sub="All your data (JSON) or policies (CSV)" onPress={() => router.push('/settings/export')} last />
      </Card>
      <H2>Privacy & support</H2>
      <Card flush>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', fontSize: 15 }}>Allow support access</Text><Text style={{ color: C.mut, fontSize: 12.5 }}>Let PolicyDesk support read your records to help you. Off by default; every view is logged.</Text></View>
          <Switch value={!!pr.allowSupport} onValueChange={(v) => st.saveProfile({ allowSupport: v })} trackColor={{ true: C.pri }} />
        </View>
        <Row icon="help-circle-outline" title="Contact support" sub="WhatsApp or email" onPress={() => { const n = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP; if (n) Linking.openURL(`https://wa.me/${n}`); else Linking.openURL('mailto:' + (process.env.EXPO_PUBLIC_SUPPORT_EMAIL || '')); }} />
        <Row icon="document-text-outline" iconColor={C.vio} iconBg={C.vioT} title="Terms & privacy policy" onPress={() => { const u = process.env.EXPO_PUBLIC_PRIVACY_URL; if (u) Linking.openURL(u); }} last />
      </Card>
      <Btn v="dang" icon="log-out-outline" title="Log out" onPress={() => confirm('Log out?', 'Your data stays saved in your account.', 'Log out', st.signOut)} />
      <Btn icon="trash-outline" title="Delete my account" onPress={delAccount} />
      <Text style={{ color: C.mut, fontSize: 12, textAlign: 'center' }}>PolicyDesk 1.0.0</Text>
    </Screen>
  );
}
