import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { CATS, CAT_KEYS, inr, polStatus, STATUS_TONE } from '../lib/domain';
import { useStore } from '../lib/store';
import { C, Icon, Note, Pill, Row, s } from './kit';

export const StatusPill = ({ p }: any) => { const st = polStatus(p); return <Pill text={st} tone={STATUS_TONE[st] || 'grey'} />; };
export function PolicyRow({ p, last }: any) {
  const st = useStore();
  const title = p.cat === 'motor' && p.motor?.vehicleNo ? p.motor.vehicleNo : p.plan || CATS[p.cat].short + ' policy';
  return <Row icon={CATS[p.cat].icon} iconColor={CATS[p.cat].color} iconBg={C.soft} title={title} sub={`${st.custName(p.customerId)} · ${p.insurer || ''} · ${inr(p.total)}`} right={<StatusPill p={p} />} onPress={() => router.push(`/policies/${p.id}`)} last={last} />;
}
export function CatSheet({ visible, mode, onClose, onPick }: any) {
  const st = useStore(); const scan = mode === 'scan';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.sheetBg} onPress={onClose}><Pressable style={s.sheet} onPress={() => {}}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Pill text={scan ? 'AI auto-fill' : 'Add new policy'} tone="green" /><Pressable onPress={onClose} accessibilityLabel="Close" style={{ padding: 8 }}><Ionicons name="close" size={22} color={C.mut} /></Pressable></View>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.ink }}>{scan ? 'Which policy do you want to upload?' : 'Which policy do you want to add?'}</Text>
        <Text style={{ color: C.mut, marginBottom: 4 }}>{scan ? 'Pick the type, then take a photo or choose the PDF.' : 'Select an insurance category.'}</Text>
        {CAT_KEYS.map((k, i) => <Row key={k} icon={CATS[k].icon} iconColor={CATS[k].color} iconBg={C.soft} title={CATS[k].name} sub={CATS[k].sub} onPress={() => { onClose(); onPick(k); }} last={i === 4} />)}
        {scan ? <Note>{st.usage?.scans || 0}/{st.plan?.scans_per_month ?? 0} scans used this month.</Note> : null}
      </Pressable></Pressable>
    </Modal>
  );
}
export const Busy = ({ visible, text = 'AI is reading your document…' }: any) => (
  <Modal visible={visible} transparent><View style={[s.sheetBg, { justifyContent: 'center', alignItems: 'center' }]}><View style={[s.card, { alignItems: 'center', gap: 12, padding: 28 }]}><ActivityIndicator size="large" color={C.pri} /><Text style={{ fontWeight: '700', color: C.ink }}>{text}</Text></View></View></Modal>
);
export const CatIcon = ({ cat }: any) => <Icon name={CATS[cat].icon} color={CATS[cat].color} bg={C.soft} />;

export const policyOpts = (st: any) => [...st.policies].sort((a: any, b: any) => st.custName(a.customerId).localeCompare(st.custName(b.customerId))).map((x: any) => [x.id, `${st.custName(x.customerId)} · ${CATS[x.cat as keyof typeof CATS].short} · ${x.policyNo || ''}`]);
