// Documents card for the customer and policy screens: list, open, add and delete files.
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { askSource, deleteDoc, DOC_KINDS, fmtSize, openDoc, pickFile, uploadDoc } from '../lib/docs';
import { fmtD } from '../lib/domain';
import { useStore } from '../lib/store';
import { Btn, C, Card, confirm, Note, Row, Select, toast } from './kit';

export function DocsCard({ customerId, policyId, defaultKind = 'Policy copy', title = 'Documents' }: any) {
  const st = useStore(); const [kind, setKind] = useState(defaultKind); const [busy, setBusy] = useState(false);
  const docs = st.documents
    .filter((d: any) => (policyId ? d.policyId === policyId : d.customerId === customerId))
    .sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const limit = st.plan?.docs_limit ?? 0;
  const add = async () => {
    const how = await askSource('Add a document', 'Take a photo or choose a PDF / image from your phone'); if (!how) return;
    const f = await pickFile(how); if (!f) return;
    setBusy(true);
    try { if (await uploadDoc(st, f, { customerId, policyId }, kind)) toast('File saved'); }
    catch (e: any) { toast(e?.message || 'Upload failed'); }
    finally { setBusy(false); }
  };
  const del = (d: any) => confirm('Delete this file?', `${d.name} will be removed permanently.`, 'Delete', async () => { if (await deleteDoc(st, d)) toast('File deleted'); });
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontWeight: '700', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: C.mut, fontSize: 12 }}>{st.documents.length} of {limit} files used</Text>
      </View>
      {docs.map((d: any, i: number) => (
        <Row key={d.id} icon={/pdf/i.test(d.mime || '') ? 'document-text-outline' : 'image-outline'} iconColor={C.blue} iconBg={C.blueT}
          title={d.kind} sub={`${d.name} · ${fmtSize(d.sizeBytes || 0)} · ${fmtD(d.createdAt)}`} onPress={() => openDoc(d)} last={i === docs.length - 1}
          right={<Pressable accessibilityLabel={'Delete ' + d.name} onPress={() => del(d)} style={{ padding: 8 }}><Ionicons name="trash-outline" size={18} color={C.red} /></Pressable>} />
      ))}
      {!docs.length ? <Text style={{ color: C.mut, fontSize: 12.5 }}>No files yet. Add the policy copy, Aadhaar, PAN or RC so they are always with you.</Text> : null}
      <Select label="Type of document" value={kind} options={DOC_KINDS} onChange={setKind} />
      {busy ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 48 }}><ActivityIndicator color={C.pri} /><Text>Uploading…</Text></View>
        : <Btn icon="attach-outline" title="Add document" onPress={add} />}
      {st.offline ? <Note warn>You are offline. Opening and adding files needs an internet connection.</Note> : null}
    </Card>
  );
}
