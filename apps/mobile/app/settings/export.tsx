import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React from 'react';
import { Alert } from 'react-native';
import { CATS, commissionOf, nextDue, polStatus, today } from '../../src/lib/domain';
import { useStore } from '../../src/lib/store';
import { Btn, Card, Note, Screen, T } from '../../src/ui/kit';

async function shareText(name: string, text: string, mime: string) {
  try { const f = new File(Paths.cache, name); if (f.exists) f.delete(); f.create(); f.write(text); await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name }); }
  catch (e: any) { Alert.alert('Export failed', e?.message || ''); }
}
export default function Export() {
  const st = useStore();
  const json = () => shareText(`policydesk-backup-${today()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), profile: st.profile, subAgents: st.subAgents, customers: st.customers, policies: st.policies, claims: st.claims, endorsements: st.endorsements, leads: st.leads, documents: st.documents.map(({ path, ...d }: any) => d) }, null, 1), 'application/json');
  const csv = () => {
    const q = (v: any) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const cols = ['Customer', 'Mobile', 'Type', 'Insurer', 'Policy no', 'Plan', 'Vehicle', 'Mode', 'Start', 'End', 'Net premium', 'GST %', 'Total premium', 'Status', 'Next due', 'Sub-agent', 'Commission'];
    const rows = st.policies.map((p: any) => { const c = st.byId('customers', p.customerId) || {}; return [c.name, c.mobile, (CATS as any)[p.cat].short, p.insurer, p.policyNo, p.plan, p.motor?.vehicleNo, p.mode, p.start, p.end, p.net, p.gstPct, p.total, polStatus(p), nextDue(p) || '', st.agentName(p.subAgentId), Math.round(commissionOf(p).comm)].map(q).join(','); });
    shareText(`policydesk-policies-${today()}.csv`, [cols.join(','), ...rows].join('\n'), 'text/csv');
  };
  return (
    <Screen title="Export backup" sub="Your data, your files">
      <Card style={{ gap: 10 }}><T b>Full backup (JSON)</T><T mut sm>Every customer, policy, lead, claim and setting.</T><Btn v="pri" icon="download-outline" title="Export backup" onPress={json} /></Card>
      <Card style={{ gap: 10 }}><T b>Policies (CSV)</T><T mut sm>Opens in Excel or Google Sheets. {st.policies.length} policies.</T><Btn icon="download-outline" title="Export policies CSV" onPress={csv} /></Card>
      <Note>Your data stays readable even after a plan ends, so you can always export it.</Note>
    </Screen>
  );
}
