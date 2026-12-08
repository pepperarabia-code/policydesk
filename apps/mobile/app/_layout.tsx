import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDueAlerts } from '../src/lib/alerts';
import { configured } from '../src/lib/supabase';
import { StoreProvider, useStore } from '../src/lib/store';
import { C } from '../src/ui/kit';

function Gate() {
  const st = useStore(); const segs = useSegments();
  const ready = st.session !== undefined && (!st.session || st.profile);
  useEffect(() => {
    if (st.session === undefined) return;
    const first = segs[0];
    if (first === 'auth-callback') return; // Google sign-in is finishing; that screen moves on by itself
    if (!st.session) { if (first !== 'login') router.replace('/login'); return; }
    if (!st.profile) return;
    if (!st.profile.onboarded) { if (first !== 'onboard') router.replace('/onboard'); return; }
    if (first === 'login' || first === 'onboard') router.replace('/');
  }, [st.session, st.profile?.onboarded, !!st.profile, segs[0]]);
  useDueAlerts(st, !!st.session && !!st.profile?.onboarded);
  if (!configured) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text style={{ fontSize: 16, textAlign: 'center' }}>This copy of PolicyDesk has no server address. Run node scripts/setup.mjs in the policydesk folder (it fills apps/mobile/.env and eas.json), then restart Expo or build again.</Text></View>;
  return (
    <>
      <StatusBar style="light" />
      {/* id={undefined}: expo-router 58's navigator props type marks `id` as required; undefined is its default. */}
      <Stack id={undefined} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
      {!ready ? <View style={{ position: 'absolute', inset: 0, backgroundColor: C.pri, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 } as any}>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>PolicyDesk</Text>
        {st.loadFailed && !st.loading ? <>
          {/* first start on this phone with no saved copy yet: nothing to show until it can reach the server */}
          <Text style={{ color: C.onPri, textAlign: 'center' }}>{st.offline ? 'No internet connection. Connect once so your records can be copied to this phone.' : 'Your data could not be loaded.'}</Text>
          <Pressable onPress={st.load} style={{ backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 }}><Text style={{ fontWeight: '700', color: C.pri }}>Try again</Text></Pressable>
          <Pressable onPress={st.signOut} style={{ padding: 8 }}><Text style={{ color: C.onPri }}>Sign out</Text></Pressable>
        </> : <ActivityIndicator color="#fff" />}
      </View> : null}
    </>
  );
}
export default function Root() {
  return <SafeAreaProvider><StoreProvider><Gate /></StoreProvider></SafeAreaProvider>;
}
