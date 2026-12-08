import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Image, Switch, Text, View } from 'react-native';
import { initials } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, C, Card, Field, Screen, toast } from '../../src/ui/kit';

export default function Branding() {
  const st = useStore(); const p = st.profile || {};
  const [tagline, setTagline] = useState(p.tagline || ''); const [showEmail, setShowEmail] = useState(p.showEmail !== false); const [photo, setPhoto] = useState(p.photo || '');
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.2, base64: true }); if (r.canceled) return;
    const a = r.assets[0]; if (!a.base64) return;
    if (a.base64.length > 400000) { toast('Image too large — choose a smaller photo'); return; }
    setPhoto('data:image/jpeg;base64,' + a.base64);
  };
  return (
    <Screen title="Poster branding" sub="Shown on every poster" footer={<Btn v="pri" style={{ flex: 1 }} title="Save branding" onPress={async () => { if (await st.saveProfile({ tagline, showEmail, photo })) { toast('Saved'); router.back(); } }} />}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.amb, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{photo ? <Image source={{ uri: photo }} style={{ width: 72, height: 72 }} /> : <Text style={{ fontWeight: '800', fontSize: 24 }}>{initials(p.name)}</Text>}</View>
          <View style={{ gap: 8, flex: 1 }}><Btn small icon="image-outline" title="Upload photo or logo" onPress={pick} />{photo ? <Btn small title="Remove" onPress={() => setPhoto('')} /> : null}</View>
        </View>
        <Field label="Tagline" value={tagline} onChangeText={setTagline} placeholder="Your trusted insurance advisor" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ fontWeight: '600' }}>Show email on posters</Text><Switch value={showEmail} onValueChange={setShowEmail} trackColor={{ true: C.pri }} /></View>
      </Card>
    </Screen>
  );
}
