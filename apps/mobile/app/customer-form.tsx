import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { digits, STATES, today, uuid } from '../src/lib/domain';
import { useStore } from '../src/lib/store';
import { Btn, C, Card, DateField, Field, Grid, Pill, Screen, Seg, Select, toast } from '../src/ui/kit';

const KYC = ['Aadhaar Card', 'PAN Card', 'Driving Licence', 'Mediclaim', 'RC Book', 'Photo', 'Other'];
export default function CustomerForm() {
  const { id, ret } = useLocalSearchParams<{ id?: string; ret?: string }>(); const st = useStore();
  const old = id ? st.byId('customers', id) : null;
  // take the draft once, on first render (takeDraft clears it, so calling it on every render would lose it)
  const [f, setF] = useState<any>(() => old || { type: 'ind', subAgentId: 'self', kyc: [], ...((ret === 'policy' && st.takeDraft()) || {}) });
  const [err, setErr] = useState<any>({}); const set = (k: string) => (v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const corp = f.type === 'corp';
  const save = async () => {
    const e: any = {}; if (!f.name?.trim()) e.name = 'Required'; if (digits(f.mobile).length < 10) e.mobile = 'Enter a 10-digit mobile';
    const dupe = !old && st.customers.find((c: any) => digits(c.mobile) && digits(c.mobile) === digits(f.mobile)); if (dupe) e.mobile = 'Already saved for ' + dupe.name;
    setErr(e); if (Object.keys(e).length) return;
    const rec = { ...f, id: f.id || uuid(), name: f.name.trim(), pan: (f.pan || '').toUpperCase() };
    if (!(await st.save('customers', rec))) return;
    toast('Customer saved');
    if (ret === 'policy') { st.setDraft({ customerId: rec.id }); router.back(); return; }
    if (old) router.back(); else router.replace(`/customers/${rec.id}`);
  };
  const sec = (title: string, children: any) => <Card style={{ gap: 12 }}><Text style={{ fontWeight: '700', fontSize: 15 }}>{title}</Text>{children}</Card>;
  return (
    <Screen title={old ? 'Edit customer' : 'Create customer'} sub={old ? old.name : 'New client onboarding'} footer={<Btn v="pri" style={{ flex: 1 }} title={old ? 'Save changes' : ret === 'policy' ? 'Save & back to policy' : 'Save customer'} onPress={save} />}>
      <Seg value={f.type} onChange={set('type')} options={[['ind', 'Individual'], ['corp', 'Corporate']]} />
      {sec('Assigned sub-agent', <Select label="Sub-agent" req value={f.subAgentId} options={st.agentOpts()} onChange={set('subAgentId')} />)}
      {sec(corp ? 'Corporate details' : 'Personal details', <>
        <Field label={corp ? 'Company name' : 'Full name'} req value={f.name} onChangeText={set('name')} error={err.name} />
        <Field label="Mobile number" req value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" error={err.mobile} />
        <Field label="Alternate mobile" value={f.alt} onChangeText={set('alt')} keyboardType="phone-pad" />
        <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
      </>)}
      {sec('Address & location', <>
        <Select label="State" value={f.state} options={STATES} onChange={set('state')} />
        <Grid><Field label="City" value={f.city} onChangeText={set('city')} /><Field label="Pincode" value={f.pincode} onChangeText={set('pincode')} keyboardType="number-pad" maxLength={6} /></Grid>
        <Field label="Full street address" value={f.street} onChangeText={set('street')} />
      </>)}
      {corp ? sec('Financial & tax information', <>
        <Field label="Annual turnover" value={f.turnover} onChangeText={set('turnover')} />
        <Grid><Field label="Company PAN" value={f.cpan} onChangeText={set('cpan')} autoCapitalize="characters" /><Field label="GSTIN" value={f.gstin} onChangeText={set('gstin')} autoCapitalize="characters" /></Grid>
        <Field label="Contact person" value={f.contact} onChangeText={set('contact')} />
      </>) : <>
        {sec('Personal demographics', <>
          <View style={{ flexDirection: 'row', gap: 10 }}><DateField label="Birth date" value={f.dob} onChange={set('dob')} /><DateField label="Anniversary" value={f.anniversary} onChange={set('anniversary')} /></View>
          <Field label="Birth place" value={f.birthPlace} onChangeText={set('birthPlace')} />
          <Text style={{ fontSize: 13, fontWeight: '600', color: C.mut }}>Gender</Text>
          <Seg value={f.gender} onChange={set('gender')} options={[['Male', 'Male'], ['Female', 'Female'], ['Other', 'Other']]} />
          <Select label="Marital status" value={f.marital} options={['Single', 'Married', 'Widowed', 'Divorced']} onChange={set('marital')} />
          <Grid><Field label="Height" value={f.height} onChangeText={set('height')} placeholder={"5'8\""} /><Field label="Weight (kg)" value={f.weight} onChangeText={set('weight')} keyboardType="numeric" /></Grid>
          <Field label="Education" value={f.education} onChangeText={set('education')} />
          <DateField label="Driving licence expiry" value={f.dlExpiry} onChange={set('dlExpiry')} />
        </>)}
        {sec('Employment & financials', <>
          <Seg value={f.empType} onChange={set('empType')} options={[['Business / Proprietor', 'Business'], ['Salaried / Job', 'Salaried']]} />
          <Field label="Name of business / employer" value={f.employer} onChangeText={set('employer')} />
          <Grid><Field label="Type of duty" value={f.duty} onChangeText={set('duty')} /><Field label="Annual income (₹)" value={f.income} onChangeText={set('income')} keyboardType="numeric" /></Grid>
          <Grid><Field label="PAN" value={f.pan} onChangeText={set('pan')} autoCapitalize="characters" maxLength={10} /><Field label="GST no." value={f.gst} onChangeText={set('gst')} autoCapitalize="characters" /></Grid>
        </>)}
      </>}
      {sec('KYC documents', <>
        <Text style={{ color: C.mut, fontSize: 12.5 }}>Tick the documents you have collected.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{KYC.map((k) => { const on = (f.kyc || []).includes(k); return <Pressable key={k} onPress={() => set('kyc')(on ? f.kyc.filter((x: string) => x !== k) : [...(f.kyc || []), k])}><Pill text={(on ? '✓ ' : '+ ') + k} tone={on ? 'green' : 'grey'} /></Pressable>; })}</View>
      </>)}
      {sec('Additional notes', <Field label="Notes & special instructions" value={f.notes} onChangeText={set('notes')} multiline />)}
    </Screen>
  );
}
