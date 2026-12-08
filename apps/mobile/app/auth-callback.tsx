// Landing route for the Google sign-in redirect (policydesk://auth-callback).
// Usually the in-app browser hands the URL straight back to signInWithGoogle; if the system opens
// this route instead, finish the sign-in from the URL here and move on.
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { sessionFromUrl } from '../src/lib/oauth';
import { C } from '../src/ui/kit';

export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (!url) return;
    sessionFromUrl(url).catch(() => false).finally(() => router.replace('/'));
  }, [url]);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pri }}><ActivityIndicator color="#fff" /></View>;
}
