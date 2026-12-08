// Policy PDFs and KYC files: stored in the agent's private folder (<agent id>/docs/) of the "docs" bucket,
// with one row per file in the documents table. Files are opened through short-lived signed links.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';
import { uuid } from './domain';
import { isNetworkError } from './store';
import { supabase } from './supabase';

export const DOC_KINDS = ['Policy copy', 'Aadhaar Card', 'PAN Card', 'Driving Licence', 'RC Book', 'Photo', 'Claim papers', 'Other'];
export const MAX_MB = 8;

export type Picked = { uri: string; name: string; mime: string };

/** Reads a local file (file:// or content://) as bytes. */
export const readBytes = (uri: string) => new File(uri).bytes();
export const readText = (uri: string) => new File(uri).text();

export const askSource = (title: string, msg: string): Promise<'camera' | 'file' | null> => new Promise((res) =>
  Alert.alert(title, msg, [
    { text: 'Take photo', onPress: () => res('camera') }, { text: 'Choose file', onPress: () => res('file') }, { text: 'Cancel', style: 'cancel', onPress: () => res(null) }
  ], { cancelable: true, onDismiss: () => res(null) }));

/** Camera photo (compressed) or a PDF / image from the phone. */
export async function pickFile(how: 'camera' | 'file', quality = 0.6): Promise<Picked | null> {
  if (how === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync(); if (!perm.granted) { Alert.alert('Camera permission needed', 'Allow camera access in your phone settings.'); return null; }
    const r = await ImagePicker.launchCameraAsync({ quality }); if (r.canceled) return null;
    return { uri: r.assets[0].uri, name: `photo-${Date.now()}.jpg`, mime: 'image/jpeg' };
  }
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true }); if (r.canceled) return null;
  const a = r.assets[0];
  return { uri: a.uri, name: a.name || 'file', mime: a.mimeType || (/\.pdf$/i.test(a.name || '') ? 'application/pdf' : 'image/jpeg') };
}

const extOf = (name: string, mime: string) => (name.split('.').pop() || (mime === 'application/pdf' ? 'pdf' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';

/** Uploads a picked file and saves its documents row. Returns the new record, or null. */
export async function uploadDoc(st: any, f: Picked, link: { customerId?: string; policyId?: string }, kind: string) {
  if (!st.active) { Alert.alert('Account inactive', 'Adding files is paused for this account.'); return null; }
  const limit = st.plan?.docs_limit ?? 0;
  if (st.documents.length >= limit) { Alert.alert('File limit reached', `Your plan stores up to ${limit} files. Delete files you no longer need to add new ones.`); return null; }
  const bytes = await readBytes(f.uri);
  if (bytes.byteLength > MAX_MB * 1024 * 1024) { Alert.alert('File too large', `Choose a file under ${MAX_MB} MB, or take a photo instead.`); return null; }
  const id = uuid();
  const path = `${st.uid}/docs/${id}.${extOf(f.name, f.mime)}`;
  const up = await supabase.storage.from('docs').upload(path, bytes, { contentType: f.mime });
  if (up.error) {
    Alert.alert('Upload failed', isNetworkError(up.error) ? 'Files need an internet connection. Try again when you are online.' : up.error.message);
    return null;
  }
  const rec = { id, customerId: link.customerId || '', policyId: link.policyId || '', kind, name: f.name, path, mime: f.mime, sizeBytes: bytes.byteLength };
  if (!(await st.save('documents', rec))) { await supabase.storage.from('docs').remove([path]); return null; }
  return rec;
}

export async function openDoc(doc: any) {
  const { data, error } = await supabase.storage.from('docs').createSignedUrl(doc.path, 600);
  if (error || !data?.signedUrl) { Alert.alert('Could not open file', error && isNetworkError(error) ? 'Files need an internet connection.' : error?.message || ''); return; }
  Linking.openURL(data.signedUrl);
}

/** Deletes the stored file, then its row. */
export async function deleteDoc(st: any, doc: any) {
  const { error } = await supabase.storage.from('docs').remove([doc.path]);
  if (error) { Alert.alert('Not deleted', isNetworkError(error) ? 'Deleting files needs an internet connection.' : error.message); return false; }
  return st.remove('documents', doc.id);
}

/**
 * Removes the stored files of a customer or policy that is about to be deleted.
 * Returns false (after telling the user) when files exist but could not be removed, so the caller
 * can stop: deleting the record anyway would leave files nobody can see or delete.
 */
export async function removeFilesFor(st: any, link: { customerId?: string; policyId?: string }) {
  const pols = link.customerId ? new Set(st.policies.filter((p: any) => p.customerId === link.customerId).map((p: any) => p.id)) : new Set([link.policyId]);
  const paths = st.documents.filter((d: any) => (link.customerId && d.customerId === link.customerId) || pols.has(d.policyId)).map((d: any) => d.path);
  if (!paths.length) return true;
  const { error } = await supabase.storage.from('docs').remove(paths);
  if (error) { Alert.alert('Not deleted', isNetworkError(error) ? 'This record has files. Deleting them needs an internet connection.' : error.message); return false; }
  return true;
}

export const fmtSize = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
