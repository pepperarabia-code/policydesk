import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { googleEnabled, signInWithGoogle } from '../src/lib/oauth';
import { supabase } from '../src/lib/supabase';
import { Btn, C, Card, Field, Note, Screen } from '../src/ui/kit';

// Supabase's own wording is technical ("Error sending confirmation email"); agents get a plain next step instead.
function codeError(message: string) {
  if (/security purposes|rate limit|too many/i.test(message)) return 'Please wait a minute, then ask for a new code.';
  if (/sending|smtp|mail/i.test(message)) return 'We could not send the code just now. Please try again in a few minutes.';
  return message;
}

export default function Login() {
  const [email, setEmail] = useState(''); const [code, setCode] = useState(''); const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [pwMode, setPwMode] = useState(false); const [pw, setPw] = useState('');
  // Password sign-in exists for accounts that have a password (e.g. the App Store / Play review demo account).
  const pwLogin = async () => {
    setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw }); setBusy(false);
    if (error) setErr('Email or password is wrong.');
  };
  const send = async () => {
    setErr(''); if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr('Enter a valid email address'); return; }
    setBusy(true); const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() }); setBusy(false);
    if (error) setErr(codeError(error.message)); else setSent(true);
  };
  const google = async () => {
    setErr(''); setBusy(true);
    try { await signInWithGoogle(); } catch (e: any) { setErr(e?.message || 'Google sign-in did not finish.'); } finally { setBusy(false); }
  };
  const verify = async () => {
    setErr(''); setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }); setBusy(false);
    if (error) setErr('That code did not work. Check it or send a new one.');
  };
  return (
    <Screen back={false} header={<View style={{ backgroundColor: C.pri, padding: 24, paddingTop: 40, gap: 8 }}><Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>PolicyDesk</Text><Text style={{ color: C.onPri, fontSize: 15 }}>Every policy, renewal and lead in one place.</Text></View>}>
      <Card style={{ gap: 14 }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>{pwMode ? 'Sign in with password' : sent ? 'Enter the code' : 'Sign in or create an account'}</Text>
        {pwMode ? (
          <>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
            <Field label="Password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoComplete="password" error={err} />
            <Btn v="pri" title={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !pw} onPress={pwLogin} />
            <Btn title="Use an email code instead" onPress={() => { setPwMode(false); setErr(''); }} />
          </>
        ) : !sent ? (
          <>
            <Note>New to PolicyDesk? Enter your email and tap Send login code. Your account is created when you type the code; there is no separate sign-up.</Note>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" error={err} />
            <Btn v="pri" title={busy ? 'Sending…' : 'Send login code'} disabled={busy} onPress={send} />
            {googleEnabled ? <>
              <Text style={{ color: C.mut, textAlign: 'center', fontSize: 12.5 }}>or</Text>
              <Btn icon="logo-google" title="Continue with Google" disabled={busy} onPress={google} />
            </> : null}
            <Btn small title="Sign in with password" onPress={() => { setPwMode(true); setErr(''); }} />
          </>
        ) : (
          <>
            <Text style={{ color: C.mut }}>We emailed a code to {email}.</Text>
            <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="6-digit code" maxLength={10} error={err} />
            <Btn v="pri" title={busy ? 'Checking…' : 'Sign in'} disabled={busy || code.length < 6} onPress={verify} />
            <Btn title="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
      </Card>
      <Text style={{ color: C.mut, fontSize: 12, textAlign: 'center' }}>By continuing you agree to the Terms of Service and Privacy Policy.</Text>
    </Screen>
  );
}
