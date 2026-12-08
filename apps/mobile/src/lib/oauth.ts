// "Continue with Google" — Android only. On iOS, offering Google sign-in would also require
// Sign in with Apple (App Store guideline 4.8), so iPhone users keep the email code.
// Turned on with EXPO_PUBLIC_GOOGLE_LOGIN=on once the Google provider is set up in Supabase (see README).
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export const googleEnabled = Platform.OS === 'android' && process.env.EXPO_PUBLIC_GOOGLE_LOGIN === 'on';

/** policydesk://auth-callback in builds, exp://…/--/auth-callback in Expo Go. Both must be allowed in Supabase. */
export const redirectUrl = () => Linking.createURL('auth-callback');

/** Reads tokens (or an error) from the redirect URL and starts the session. */
export async function sessionFromUrl(url: string) {
  const part = (url.split('#')[1] || url.split('?')[1] || '');
  const q = new URLSearchParams(part);
  const err = q.get('error_description') || q.get('error');
  if (err) throw new Error(err.replace(/\+/g, ' '));
  const code = q.get('code');
  if (code) { const { error } = await supabase.auth.exchangeCodeForSession(code); if (error) throw error; return true; }
  const access_token = q.get('access_token'), refresh_token = q.get('refresh_token');
  if (!access_token || !refresh_token) return false;
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw error;
  return true;
}

/** Opens Google in an in-app browser tab. Returns true when signed in, false when the user closed it. */
export async function signInWithGoogle() {
  const redirectTo = redirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } });
  if (error || !data?.url) throw error || new Error('Could not start Google sign-in.');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return false;
  return sessionFromUrl(res.url);
}
