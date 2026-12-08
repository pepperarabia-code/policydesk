// Poster designs drawn with plain views so they can be captured as images (react-native-view-shot)
import React from 'react';
import { Image, Platform, Text, View } from 'react-native';
import { initials, today } from '../lib/domain';

export const POSTERS = [
  { id: 'newyear', cat: 'Festivals', name: 'New Year', date: '01-01', head: 'Happy New Year', msg: 'May the year ahead be safe, healthy and secure.' },
  { id: 'republic', cat: 'Festivals', name: 'Republic Day', date: '01-26', head: 'Happy Republic Day', msg: 'Proud of our nation. Committed to protecting your family.' },
  { id: 'independence', cat: 'Festivals', name: 'Independence Day', date: '08-15', head: 'Happy Independence Day', msg: 'Freedom from worry starts with the right cover.' },
  { id: 'christmas', cat: 'Festivals', name: 'Christmas', date: '12-25', head: 'Merry Christmas', msg: 'Wishing you joy, peace and good health this season.' },
  { id: 'birthday', cat: 'Greetings', name: 'Birthday', head: 'Happy Birthday', msg: 'Wishing you a wonderful year full of health and happiness.', to: true },
  { id: 'anniversary', cat: 'Greetings', name: 'Anniversary', head: 'Happy Anniversary', msg: 'Wishing you both a lifetime of love and happiness.', to: true },
  { id: 'morning', cat: 'Greetings', name: 'Good morning', head: 'Good Morning', msg: 'A secure family is a happy family. Have a great day!' },
  { id: 'ncb', cat: 'Insurance tips', name: 'No-Claim Bonus', head: 'Renew on time, keep your No-Claim Bonus', msg: 'A lapsed motor policy can cost you your NCB discount. Talk to me before your renewal date.' },
  { id: 'health', cat: 'Insurance tips', name: 'Health cover', head: 'Medical costs rise every year', msg: 'Is your family health cover still enough? Let me review it for free.' },
  { id: 'term', cat: 'Insurance tips', name: 'Term plan', head: 'Protect your family’s future', msg: 'A term plan gives your family financial security if the unexpected happens.' }
];
const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
const BG: Record<string, [string, string, string]> = { newyear: ['#1B1A47', '#FDE68A', '#E0E7FF'], republic: ['#FFF7ED', '#7C2D12', '#7C2D12'], independence: ['#FFF7ED', '#7C2D12', '#7C2D12'], christmas: ['#9F1239', '#FFFFFF', '#FFE4E6'], birthday: ['#FCE7F3', '#9D174D', '#831843'], anniversary: ['#FFF1F2', '#9F1239', '#881337'], morning: ['#E0F2FE', '#0C4A6E', '#075985'], ncb: ['#0E6B4F', '#FFFFFF', '#CDE7DC'], health: ['#134E4A', '#FFFFFF', '#CCFBF1'], term: ['#1E3A8A', '#FFFFFF', '#DBEAFE'] };
const dot = (x: number, y: number, r: number, c: string, k: string, S: number, extra: any = {}) => <View key={k} style={{ position: 'absolute', left: (x - r) * S, top: (y - r) * S, width: r * 2 * S, height: r * 2 * S, borderRadius: r * S, backgroundColor: c, ...extra }} />;

export function Poster({ t, head, msg, to, profile, width = 360 }: any) {
  const S = width / 360; const H = 450 * S; const [bg, ink, sub] = BG[t.id] || [t.color || '#0E6B4F', '#FFFFFF', '#E5E7EB'];
  const tip = t.cat === 'Insurance tips'; const art: any[] = [];
  if (t.id === 'newyear') { for (let i = 0; i < 30; i++) art.push(dot((i * 67) % 360, (i * 29) % 300, 1.5 + (i % 3), 'rgba(253,230,138,0.5)', 's' + i, S)); art.push(<Text key="y" style={{ position: 'absolute', top: 150 * S, width: '100%', textAlign: 'center', color: '#FDE68A', fontSize: 72 * S, fontWeight: '800' }}>{+today().slice(0, 4) + (today().slice(5) > '06-30' ? 1 : 0)}</Text>); }
  if (t.id === 'republic' || t.id === 'independence') { art.push(<View key="o" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 50 * S, backgroundColor: '#F97316' }} />, <View key="g" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 50 * S, backgroundColor: '#15803D' }} />, dot(180, 165, 36, 'transparent', 'c', S, { borderWidth: 3 * S, borderColor: '#1E3A8A' })); }
  if (t.id === 'christmas') { [[0, 85], [24, 66], [48, 46]].forEach(([dy, w], i) => art.push(<View key={'t' + i} style={{ position: 'absolute', left: (180 - w) * S, top: (110 + dy) * S, width: 0, height: 0, borderLeftWidth: w * S, borderRightWidth: w * S, borderBottomWidth: 64 * S, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#166534', transform: [{ rotate: '180deg' }] }} />)); art.push(dot(180, 100, 8, '#FDE68A', 'star', S)); }
  if (t.id === 'birthday') [['#F472B6', 60, 80, 30], ['#FBBF24', 300, 70, 26], ['#60A5FA', 275, 140, 20], ['#A78BFA', 85, 155, 18]].forEach(([c, x, y, r]: any, i) => art.push(dot(x, y, r, c, 'b' + i, S)));
  if (t.id === 'anniversary') art.push(dot(157, 155, 40, 'transparent', 'r1', S, { borderWidth: 5 * S, borderColor: '#E11D48' }), dot(203, 155, 40, 'transparent', 'r2', S, { borderWidth: 5 * S, borderColor: '#F59E0B' }));
  if (t.id === 'morning') art.push(dot(180, 170, 76, 'rgba(251,191,36,0.25)', 'h', S), dot(180, 170, 56, '#FBBF24', 'sun', S), <View key="sea" style={{ position: 'absolute', left: 0, right: 0, top: 213 * S, bottom: 0, backgroundColor: '#BAE6FD' }} />);
  if (t.id === 'ncb') art.push(<Text key="n" style={{ position: 'absolute', top: 95 * S, width: '100%', textAlign: 'center', color: '#F59E0B', fontSize: 64 * S, fontWeight: '800' }}>NCB</Text>);
  if (t.id === 'health') art.push(<View key="v" style={{ position: 'absolute', left: 163 * S, top: 95 * S, width: 34 * S, height: 100 * S, backgroundColor: '#2DD4BF' }} />, <View key="h" style={{ position: 'absolute', left: 130 * S, top: 128 * S, width: 100 * S, height: 34 * S, backgroundColor: '#2DD4BF' }} />);
  if (t.id === 'term') art.push(<View key="sh" style={{ position: 'absolute', left: 125 * S, top: 85 * S, width: 110 * S, height: 130 * S, backgroundColor: '#F59E0B', borderTopLeftRadius: 14 * S, borderTopRightRadius: 14 * S, borderBottomLeftRadius: 55 * S, borderBottomRightRadius: 55 * S }} />);
  const pr = profile || {};
  return (
    <View style={{ width, height: H + 76 * S, backgroundColor: bg, overflow: 'hidden' }}>
      <View style={{ height: H }}>
        {art}
        <View style={{ position: 'absolute', left: 24 * S, right: 24 * S, top: (t.id === 'newyear' ? 70 : tip ? 245 : t.id === 'christmas' ? 270 : 255) * S, alignItems: 'center' }}>
          <Text style={tip ? { color: ink, fontSize: 22 * S, fontWeight: '800', textAlign: 'center' } : { color: ink, fontSize: 32 * S, fontFamily: serif, fontStyle: 'italic', fontWeight: '700', textAlign: 'center' }}>{head}</Text>
          {to && t.to ? <Text style={{ color: ink, fontSize: 22 * S, fontWeight: '700', marginTop: 4 * S }}>{to}</Text> : null}
          <Text style={{ color: sub, fontSize: 12.5 * S, textAlign: 'center', marginTop: (t.id === 'newyear' ? 180 : 10) * S, lineHeight: 18 * S }}>{msg}</Text>
        </View>
      </View>
      <View style={{ height: 76 * S, backgroundColor: '#fff', borderTopWidth: 3 * S, borderTopColor: '#0E6B4F', flexDirection: 'row', alignItems: 'center', gap: 12 * S, paddingHorizontal: 16 * S }}>
        <View style={{ width: 52 * S, height: 52 * S, borderRadius: 26 * S, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{pr.photo ? <Image source={{ uri: pr.photo }} style={{ width: 52 * S, height: 52 * S }} /> : <Text style={{ fontWeight: '800', fontSize: 20 * S, color: '#14201B' }}>{initials(pr.name)}</Text>}</View>
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', fontSize: 17 * S, color: '#14201B' }} numberOfLines={1}>{pr.name || 'Your name'}</Text><Text style={{ fontSize: 11 * S, color: '#56665F' }} numberOfLines={1}>{pr.agency || pr.tagline || ''}</Text><Text style={{ fontSize: 12 * S, color: '#0E6B4F', fontWeight: '700' }} numberOfLines={1}>{[pr.mobile, pr.showEmail !== false ? pr.email : ''].filter(Boolean).join('  ·  ')}</Text></View>
      </View>
    </View>
  );
}
