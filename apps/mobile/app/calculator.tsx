import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { inr, num } from '../src/lib/domain';
import { C, Card, Field, Grid, KV, Note, Screen, Select } from '../src/ui/kit';

export default function Calculator() {
  const [f, setF] = useState<any>({ idv: '500000', rate: '3', disc: '0', ncb: '20', addon: '0', tp: '', pa: '0', gst: '18' });
  const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v })); const g = (k: string) => num(f[k]);
  const od0 = (g('idv') * g('rate')) / 100, od1 = od0 * (1 - g('disc') / 100), ncb = (od1 * g('ncb')) / 100, od = od1 - ncb;
  const net = od + g('addon') + g('tp') + g('pa'), gst = (net * g('gst')) / 100;
  return (
    <Screen title="Motor insurance calculator" sub="Quick premium estimate">
      <Card style={{ gap: 12 }}>
        <Grid><Field label="IDV (₹)" value={f.idv} onChangeText={set('idv')} keyboardType="numeric" /><Field label="OD rate %" value={f.rate} onChangeText={set('rate')} keyboardType="numeric" /></Grid>
        <Grid><Field label="OD discount %" value={f.disc} onChangeText={set('disc')} keyboardType="numeric" /><Select label="NCB %" value={f.ncb} options={['0', '20', '25', '35', '45', '50']} onChange={set('ncb')} /></Grid>
        <Grid><Field label="Add-ons (₹)" value={f.addon} onChangeText={set('addon')} keyboardType="numeric" /><Field label="TP premium (₹)" value={f.tp} onChangeText={set('tp')} keyboardType="numeric" placeholder="As per tariff" /></Grid>
        <Grid><Field label="PA owner-driver (₹)" value={f.pa} onChangeText={set('pa')} keyboardType="numeric" /><Field label="GST %" value={f.gst} onChangeText={set('gst')} keyboardType="numeric" /></Grid>
      </Card>
      <Card>
        <KV k="Basic OD" v={inr(od0)} /><KV k="After discount" v={inr(od1)} /><KV k={`NCB (${g('ncb')}%)`} v={'− ' + inr(ncb)} /><KV k="Net OD" v={inr(od)} /><KV k="Add-ons + TP + PA" v={inr(g('addon') + g('tp') + g('pa'))} /><KV k="Net premium" v={inr(net)} /><KV k={`GST (${g('gst')}%)`} v={inr(gst)} last />
        <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12, marginTop: 8 }}><Text style={{ fontWeight: '700', fontSize: 12 }}>Total premium</Text><Text style={{ fontSize: 24, fontWeight: '800', color: C.pri }}>{inr(net + gst)}</Text></View>
      </Card>
      <Note>Estimate only. Use the OD rate, TP premium and add-on prices from the insurer you are quoting.</Note>
    </Screen>
  );
}
