// Small UI kit in the PolicyDesk brand (emerald + amber)
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtD, iso, parseD } from '../lib/domain';

export const C = {
  pri: '#0E6B4F', priD: '#0A4F3B', tint: '#E4F2EB', amb: '#F59E0B', ambT: '#FFF7E0', ambInk: '#8A3B08', bg: '#F4F7F5', card: '#FFFFFF', ink: '#14201B', mut: '#56665F',
  line: '#E1E9E5', soft: '#EEF3F0', red: '#B42318', redT: '#FDECEA', blue: '#1D4ED8', blueT: '#E8EFFE', vio: '#6D28D9', vioT: '#F1EBFE', wa: '#15803D', waT: '#E9F9EF', onPri: '#CDE7DC'
};
const TONES: Record<string, [string, string]> = { green: [C.tint, C.pri], amber: [C.ambT, C.ambInk], red: [C.redT, C.red], blue: [C.blueT, C.blue], violet: [C.vioT, C.vio], grey: [C.soft, C.mut] };

export const toast = (m: string) => { if (Platform.OS === 'android') ToastAndroid.show(m, ToastAndroid.SHORT); };
export const confirm = (title: string, msg: string, ok: string, fn: () => void, danger = true) =>
  Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: ok, style: danger ? 'destructive' : 'default', onPress: fn }]);

export function Screen({ title, sub, back = true, right, children, footer, scroll = true, header }: any) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.pri }} edges={['top']}>
      {header || (
        <View style={s.top}>
          {back && <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={s.ib}><Ionicons name="arrow-back" size={22} color="#fff" /></Pressable>}
          <View style={{ flex: 1, marginLeft: back ? 0 : 6 }}><Text style={s.h1} numberOfLines={1}>{title}</Text>{sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}</View>
          {right}
        </View>
      )}
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: footer ? 110 : 40 }} keyboardShouldPersistTaps="handled">{children}</ScrollView> : <View style={{ flex: 1 }}>{children}</View>}
        {footer ? <SafeAreaView edges={['bottom']} style={s.foot}>{footer}</SafeAreaView> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export const HeaderBtn = ({ icon, onPress, label }: any) => <Pressable accessibilityLabel={label} onPress={onPress} style={s.ib}><Ionicons name={icon} size={21} color="#fff" /></Pressable>;
export const Card = ({ children, style, flush }: any) => <View style={[s.card, flush && { paddingVertical: 0 }, style]}>{children}</View>;
export const H2 = ({ children, right }: any) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}><Text style={s.h2}>{children}</Text>{right}</View>;
export const T = ({ children, style, mut, sm, b, numberOfLines }: any) => <Text numberOfLines={numberOfLines} style={[{ color: mut ? C.mut : C.ink, fontSize: sm ? 13 : 15 }, b && { fontWeight: '700' }, style]}>{children}</Text>;
export const Icon = ({ name, color = C.pri, bg = C.tint, size = 20, box = 42 }: any) => <View style={{ width: box, height: box, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={name} size={size} color={color} /></View>;
export function Row({ icon, iconColor, iconBg, title, sub, sub2, sub2Color, right, onPress, last, chevron = true }: any) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.row, last && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
      {icon ? <Icon name={icon} color={iconColor} bg={iconBg} /> : null}
      <View style={{ flex: 1, gap: 2 }}><Text style={{ fontWeight: '600', fontSize: 15, color: C.ink }} numberOfLines={1}>{title}</Text>{sub ? <Text style={{ fontSize: 12.5, color: C.mut }} numberOfLines={2}>{sub}</Text> : null}{sub2 ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: sub2Color || C.ambInk }}>{sub2}</Text> : null}</View>
      {right}
      {onPress && chevron && !right ? <Ionicons name="chevron-forward" size={18} color={C.mut} /> : null}
    </Pressable>
  );
}
export function Btn({ title, onPress, v = 'def', icon, disabled, style, small }: any) {
  const map: any = { def: [C.card, C.ink, C.line], pri: [C.pri, '#fff', C.pri], amb: [C.amb, C.ink, C.amb], wa: [C.waT, C.wa, C.waT], dang: [C.redT, C.red, C.redT] };
  const [bg, fg, bd] = map[v];
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.btn, small && { height: 40, borderRadius: 10 }, { backgroundColor: bg, borderColor: bd, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}<Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13.5 : 15 }}>{title}</Text>
    </Pressable>
  );
}
export const Pill = ({ text, tone = 'grey' }: any) => { const [bg, fg] = TONES[tone] || TONES.grey; return <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 11.5, fontWeight: '700' }}>{text}</Text></View>; };
export const New = () => <View style={{ backgroundColor: C.ink, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 }}><Text style={{ color: C.amb, fontSize: 9.5, fontWeight: '800' }}>NEW</Text></View>;
export function Chips({ items, value, onChange }: any) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16, paddingHorizontal: 16, flexGrow: 0 }}>
      {items.map(([k, label, n]: any) => { const on = k === value; return (
        <Pressable key={k} onPress={() => onChange(k)} style={[s.chip, on && { backgroundColor: C.pri, borderColor: C.pri }]}><Text style={{ color: on ? '#fff' : C.mut, fontWeight: '600', fontSize: 13.5 }}>{label}{n != null ? `  ${n}` : ''}</Text></Pressable>
      ); })}
      <View style={{ width: 16 }} />
    </ScrollView>
  );
}
export function Seg({ options, value, onChange }: any) {
  return <View style={s.seg}>{options.map(([k, label]: any) => <Pressable key={k} onPress={() => onChange(k)} style={[s.segB, value === k && s.segOn]}><Text style={{ fontWeight: '700', color: value === k ? C.pri : C.mut, fontSize: 14 }}>{label}</Text></Pressable>)}</View>;
}
export function Field({ label, value, onChangeText, req, ai, error, multiline, link, ...rest }: any) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.lbl}>{label}{req ? ' *' : ''}</Text>{link}</View>
      <TextInput value={value == null ? '' : String(value)} onChangeText={onChangeText} placeholderTextColor="#8A9893" multiline={multiline}
        style={[s.input, multiline && { height: 90, textAlignVertical: 'top', paddingTop: 12 }, ai && { borderColor: C.amb, backgroundColor: C.ambT }, error && { borderColor: C.red }]} {...rest} />
      {error ? <Text style={{ color: C.red, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}
export function Select({ label, value, options, onChange, req, ai, error, placeholder = 'Select', link }: any) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const opts = options.map((o: any) => (Array.isArray(o) ? o : [o, o]));
  const cur = opts.find(([v]: any) => String(v) === String(value ?? ''));
  const list = q ? opts.filter(([, l]: any) => String(l).toLowerCase().includes(q.toLowerCase())) : opts;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.lbl}>{label}{req ? ' *' : ''}</Text>{link}</View>
      <Pressable onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, ai && { borderColor: C.amb, backgroundColor: C.ambT }, error && { borderColor: C.red }]}>
        <Text style={{ color: cur ? C.ink : '#8A9893', fontSize: 16, flex: 1 }} numberOfLines={1}>{cur ? cur[1] : placeholder}</Text><Ionicons name="chevron-down" size={18} color={C.mut} />
      </Pressable>
      {error ? <Text style={{ color: C.red, fontSize: 12 }}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.sheetBg} onPress={() => setOpen(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <Text style={[s.h2, { marginBottom: 8 }]}>{label}</Text>
            {opts.length > 8 ? <TextInput placeholder="Search" value={q} onChangeText={setQ} style={[s.input, { marginBottom: 8 }]} placeholderTextColor="#8A9893" /> : null}
            <FlatList data={list} keyExtractor={(i: any) => String(i[0])} style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled"
              renderItem={({ item }: any) => <Pressable onPress={() => { onChange(item[0]); setOpen(false); setQ(''); }} style={[s.row, { paddingHorizontal: 4 }]}><Text style={{ flex: 1, fontSize: 15, color: C.ink, fontWeight: String(item[0]) === String(value) ? '700' : '400' }}>{item[1]}</Text>{String(item[0]) === String(value) ? <Ionicons name="checkmark" size={20} color={C.pri} /> : null}</Pressable>} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
export function DateField({ label, value, onChange, req, ai, error }: any) {
  const [open, setOpen] = useState(false);
  const d = parseD(value) || new Date();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Text style={s.lbl}>{label}{req ? ' *' : ''}</Text>
      <Pressable onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, ai && { borderColor: C.amb, backgroundColor: C.ambT }, error && { borderColor: C.red }]}>
        <Text style={{ color: value ? C.ink : '#8A9893', fontSize: 15 }}>{value ? fmtD(value) : 'Pick date'}</Text><Ionicons name="calendar-outline" size={18} color={C.mut} />
      </Pressable>
      {error ? <Text style={{ color: C.red, fontSize: 12 }}>{error}</Text> : null}
      {open && Platform.OS === 'android' ? <DateTimePicker value={d} mode="date" onChange={(e: any, dt?: Date) => { setOpen(false); if (e.type === 'set' && dt) onChange(iso(dt)); }} /> : null}
      {Platform.OS === 'ios' ? (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable style={s.sheetBg} onPress={() => setOpen(false)}><Pressable style={s.sheet} onPress={() => {}}>
            <DateTimePicker value={d} mode="date" display="inline" onChange={(_e: any, dt?: Date) => { if (dt) onChange(iso(dt)); }} />
            <View style={{ flexDirection: 'row', gap: 10 }}>{value ? <Btn title="Clear" style={{ flex: 1 }} onPress={() => { onChange(''); setOpen(false); }} /> : null}<Btn title="Done" v="pri" style={{ flex: 1 }} onPress={() => { if (!value) onChange(iso(d)); setOpen(false); }} /></View>
          </Pressable></Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
export const Grid = ({ children, cols = 2, gap = 10 }: any) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{React.Children.toArray(children).map((c, i) => <View key={i} style={{ width: `${100 / cols - (cols > 1 ? 2.5 : 0)}%` as any, flexGrow: 1 }}>{c}</View>)}</View>;
export const KV = ({ k, v, last, color }: any) => (v === '' || v == null ? null : <View style={[s.kv, last && { borderBottomWidth: 0 }]}><Text style={{ color: C.mut, fontSize: 14 }}>{k}</Text><Text style={{ fontWeight: '600', fontSize: 14, flexShrink: 1, textAlign: 'right', color: color || C.ink }}>{String(v)}</Text></View>);
export const Empty = ({ icon = 'folder-open-outline', title, msg, children }: any) => <View style={{ alignItems: 'center', padding: 36, gap: 6 }}><Icon name={icon} box={64} size={28} /><Text style={{ fontWeight: '700', fontSize: 16, color: C.ink, marginTop: 6 }}>{title}</Text>{msg ? <Text style={{ color: C.mut, textAlign: 'center' }}>{msg}</Text> : null}{children}</View>;
export function Acc({ n, title, badge, children, open: o0 = false }: any) {
  const [open, setOpen] = useState(o0);
  const tone = badge === 'Mandatory' ? 'red' : badge === 'Optional' ? 'grey' : 'blue';
  return (
    <View style={s.card}>
      <Pressable onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
        {n ? <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontWeight: '700', fontSize: 12 }}>{n}</Text></View> : null}
        <Text style={{ flex: 1, fontWeight: '700', fontSize: 15, color: C.ink }}>{title}</Text>{badge ? <Pill text={badge} tone={tone} /> : null}<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.mut} />
      </Pressable>
      {open ? <View style={{ gap: 12, marginTop: 12 }}>{children}</View> : null}
    </View>
  );
}
export const Note = ({ children, warn }: any) => <View style={{ backgroundColor: warn ? C.ambT : C.soft, borderRadius: 12, padding: 12 }}><Text style={{ fontSize: 12.5, color: warn ? C.ambInk : C.mut }}>{children}</Text></View>;
export function Stat({ icon, n, label, pill, tone = 'green', onPress }: any) {
  const [bg, fg] = TONES[tone];
  return (
    <Pressable onPress={onPress} style={[s.card, { gap: 2 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}><Icon name={icon} color={fg} bg={bg} box={36} size={18} />{pill ? <Pill text={pill} tone={tone} /> : null}</View>
      <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink }}>{n}</Text><Text style={{ color: C.mut, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
export const Tile = ({ icon, label, onPress, badge }: any) => <Pressable onPress={onPress} style={[s.card, { alignItems: 'center', gap: 8, minHeight: 96, justifyContent: 'center', paddingHorizontal: 6 }]}><Icon name={icon} />{<Text style={{ fontSize: 12.5, fontWeight: '600', textAlign: 'center', color: C.ink }}>{label}</Text>}{badge}</Pressable>;
export const Fab = ({ title, onPress, icon = 'add' }: any) => <View style={{ position: 'absolute', right: 16, bottom: 24 }}><Btn v="pri" title={title} icon={icon} onPress={onPress} style={{ height: 52, borderRadius: 16, elevation: 4 }} /></View>;
export const Search = ({ value, onChangeText, placeholder }: any) => (
  <View style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}><Ionicons name="search" size={18} color={C.mut} /><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#8A9893" style={{ flex: 1, fontSize: 16, color: C.ink }} autoCorrect={false} /></View>
);

export const s = StyleSheet.create({
  top: { backgroundColor: C.pri, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 10, minHeight: 60 },
  h1: { color: '#fff', fontSize: 18, fontWeight: '700' }, sub: { color: C.onPri, fontSize: 12.5 },
  h2: { fontSize: 16, fontWeight: '700', color: C.ink },
  ib: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  btn: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
  seg: { flexDirection: 'row', gap: 4, backgroundColor: C.soft, padding: 4, borderRadius: 14 },
  segB: { flex: 1, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.card, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  lbl: { fontSize: 13, fontWeight: '600', color: C.mut },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 12, backgroundColor: C.card, paddingHorizontal: 14, fontSize: 16, color: C.ink },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, flexDirection: 'row', gap: 10 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(5,12,9,.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 32, gap: 8 }
});
