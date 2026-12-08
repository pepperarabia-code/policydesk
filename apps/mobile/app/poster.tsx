import * as Sharing from 'expo-sharing';
import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, Linking, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { useStore } from '../src/lib/store';
import { Btn, Card, Field, Note, Screen } from '../src/ui/kit';
import { Poster, POSTERS } from '../src/ui/poster';

export default function PosterEditor() {
  const { t: tid, to: to0 } = useLocalSearchParams<{ t: string; to?: string }>(); const st = useStore(); const { width } = useWindowDimensions();
  const custom = st.posterTemplates.find((p: any) => p.id === tid);
  const t: any = POSTERS.find((p) => p.id === tid) || (custom ? { id: custom.id, cat: custom.cat, name: custom.name, head: custom.head, msg: custom.msg, color: custom.color } : POSTERS[0]);
  const [head, setHead] = useState(t.head); const [msg, setMsg] = useState(t.msg || ''); const [to, setTo] = useState(to0 || '');
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const share = async () => {
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: Math.round(1080 * (526 / 360)) });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share poster' }); else Alert.alert('Saved', uri);
    } catch (e: any) { Alert.alert('Could not create image', e?.message || ''); }
  };
  const w = Math.min(width - 32, 480);
  return (
    <Screen title={t.name + ' poster'} sub="Edit the words, then share" footer={<><Btn v="wa" style={{ flex: 1 }} icon="logo-whatsapp" title="Text only" onPress={() => Linking.openURL('https://wa.me/?text=' + encodeURIComponent(`${msg} — ${st.profile?.name} ${st.profile?.mobile || ''}`))} /><Btn v="pri" style={{ flex: 1 }} icon="share-social-outline" title="Share image" onPress={share} /></>}>
      <View ref={ref} collapsable={false} style={{ alignSelf: 'center', borderRadius: 12, overflow: 'hidden' }}><Poster t={t} head={head} msg={msg} to={to} profile={st.profile} width={w} /></View>
      <Card style={{ gap: 12 }}>
        <Field label="Headline" value={head} onChangeText={setHead} />
        {t.to ? <Field label="Name on poster" value={to} onChangeText={setTo} placeholder="e.g. Anita" /> : null}
        <Field label="Message" value={msg} onChangeText={setMsg} multiline />
      </Card>
      <Note>Share image opens WhatsApp, Instagram or your gallery with the poster.</Note>
    </Screen>
  );
}
