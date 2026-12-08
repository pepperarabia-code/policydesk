// App data: loads the signed-in agent's records from Supabase, keeps a device copy for offline use,
// and writes changes back. A change made without internet waits in an outbox on the phone and is sent
// as soon as the connection returns. Row-level security on the server guarantees an agent only ever
// gets their own rows.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform, ToastAndroid } from 'react-native';
import { supabase } from './supabase';
import { num, today } from './domain';

export type Kind = 'subAgents' | 'customers' | 'policies' | 'claims' | 'endorsements' | 'leads' | 'documents';
export const KINDS: Kind[] = ['subAgents', 'customers', 'policies', 'claims', 'endorsements', 'leads', 'documents'];
const TABLE: Record<Kind, string> = { subAgents: 'sub_agents', customers: 'customers', policies: 'policies', claims: 'claims', endorsements: 'endorsements', leads: 'leads', documents: 'documents' };
const CORE: Record<Kind, string[]> = {
  subAgents: ['id', 'name', 'mobile', 'email', 'share'],
  customers: ['id', 'type', 'name', 'mobile', 'email', 'sub_agent_id', 'dob', 'anniversary', 'created_at'],
  policies: ['id', 'customer_id', 'cat', 'policy_no', 'insurer', 'holder', 'sub_agent_id', 'mode', 'start_date', 'end_date', 'maturity', 'net', 'gst_pct', 'total', 'comm_pct', 'sub_share', 'commission', 'paid', 'renewed_to', 'status_override', 'created_at'],
  claims: ['id', 'policy_id', 'date', 'type', 'claimed', 'settled', 'status', 'created_at'],
  endorsements: ['id', 'policy_id', 'date', 'type', 'premium', 'status', 'created_at'],
  leads: ['id', 'name', 'mobile', 'cat', 'status', 'sub_agent_id', 'follow_up', 'customer_id', 'created_at'],
  documents: ['id', 'customer_id', 'policy_id', 'kind', 'name', 'path', 'mime', 'size_bytes', 'created_at']
};
const DATES = new Set(['dob', 'anniversary', 'start_date', 'end_date', 'maturity', 'date', 'follow_up']);
const NUMS = new Set(['share', 'net', 'gst_pct', 'total', 'comm_pct', 'sub_share', 'commission', 'claimed', 'settled', 'premium', 'size_bytes']);
const UUIDS = new Set(['customer_id', 'policy_id', 'renewed_to']);
const CHUNK = 200; // rows per upsert call
export const snake = (k: string) => (k === 'start' ? 'start_date' : k === 'end' ? 'end_date' : k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase()));
export const camel = (c: string) => (c === 'start_date' ? 'start' : c === 'end_date' ? 'end' : c.replace(/_([a-z])/g, (_, x) => x.toUpperCase()));

export function toRow(kind: Kind, rec: any, uid: string) {
  const row: any = { agent_id: uid, extra: {} };
  for (const [k, v] of Object.entries(rec)) {
    if (['agentId', 'extra', 'updatedAt', 'createdAt'].includes(k)) continue;
    const sk = snake(k);
    if (CORE[kind].includes(sk)) row[sk] = DATES.has(sk) || UUIDS.has(sk) ? (v ? v : null) : NUMS.has(sk) ? num(v) : v;
    else if (v !== undefined) row.extra[k] = v;
  }
  return row;
}
export function fromRow(kind: Kind, row: any) {
  const rec: any = { ...(row.extra || {}) };
  for (const c of CORE[kind]) if (c in row) rec[camel(c)] = DATES.has(c) || UUIDS.has(c) ? row[c] || '' : NUMS.has(c) ? Number(row[c] || 0) : row[c];
  if (row.created_at) rec.createdAt = String(row.created_at).slice(0, 10);
  if (kind === 'policies' && !rec.subAgentId) rec.subAgentId = 'self';
  if (kind === 'customers' && !rec.subAgentId) rec.subAgentId = 'self';
  return rec;
}
const profileFrom = (row: any) => { const p: any = {}; for (const [k, v] of Object.entries(row || {})) p[camel(k)] = v; return p; };

/** True when a Supabase error means "no connection" rather than "the server said no". */
export const isNetworkError = (e: any) => !!e && !e.code && /network|fetch|timed? ?out|abort|connection|offline/i.test(String(e.message || e));
const friendly = (msg: string) => (/row-level security|policy/i.test(msg) ? 'Adding and editing records is paused for this account. You can still view and export your data.' : msg);
const note = (m: string) => { if (Platform.OS === 'android') ToastAndroid.show(m, ToastAndroid.SHORT); };

type Op = { op: 'save'; kind: Kind; recs: any[] } | { op: 'remove'; kind: Kind; id: string };
type State = { profile: any; plans: any[]; usage: any; announcements: any[]; posterTemplates: any[] } & Record<Kind, any[]>;
const EMPTY: State = { profile: null, plans: [], usage: { scans: 0, whatsapp: 0 }, announcements: [], posterTemplates: [], subAgents: [], customers: [], policies: [], claims: [], endorsements: [], leads: [], documents: [] };

function upsertLocal(list: any[], recs: any[]) {
  const ids = new Map(recs.map((r) => [r.id, r]));
  const out = list.map((r) => (ids.has(r.id) ? ids.get(r.id) : r));
  const have = new Set(list.map((r) => r.id));
  for (const r of recs) if (!have.has(r.id)) out.push(r);
  return out;
}
/** Removes a record and, like the database's cascades, everything that hangs off it. */
function removeLocal(st: State, kind: Kind, id: string): State {
  const n: State = { ...st, [kind]: st[kind].filter((r) => r.id !== id) };
  if (kind === 'customers') {
    const pols = new Set(st.policies.filter((p) => p.customerId === id).map((p) => p.id));
    n.policies = st.policies.filter((p) => !pols.has(p.id));
    n.claims = st.claims.filter((c) => !pols.has(c.policyId));
    n.endorsements = st.endorsements.filter((c) => !pols.has(c.policyId));
    n.documents = st.documents.filter((d) => d.customerId !== id && !pols.has(d.policyId));
  }
  if (kind === 'policies') {
    n.claims = st.claims.filter((c) => c.policyId !== id);
    n.endorsements = st.endorsements.filter((c) => c.policyId !== id);
    n.documents = st.documents.filter((d) => d.policyId !== id);
  }
  return n;
}
const applyOp = (st: State, o: Op): State => (o.op === 'save' ? { ...st, [o.kind]: upsertLocal(st[o.kind], o.recs) } : removeLocal(st, o.kind, o.id));

const Ctx = createContext<any>(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<any>(undefined);
  const [s, setS] = useState<State>(EMPTY);
  const sRef = useRef<State>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false); // last load did not finish (no internet, or a server error)
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);
  const outbox = useRef<Op[]>([]);
  const flushing = useRef(false);
  const loadRef = useRef<() => Promise<void>>(async () => {});
  const draft = useRef<any>(null);
  const uid = session?.user?.id as string | undefined;
  const cacheKey = uid ? 'pd_cache_' + uid : '';
  const boxKey = uid ? 'pd_outbox_' + uid : '';

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, sess) => setSession(sess ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const commit = useCallback((next: State) => {
    sRef.current = next; setS(next);
    if (cacheKey) AsyncStorage.setItem(cacheKey, JSON.stringify(next)).catch(() => {});
  }, [cacheKey]);
  const update = useCallback((fn: (p: State) => State) => commit(fn(sRef.current)), [commit]);
  const saveBox = useCallback(() => {
    setPending(outbox.current.length);
    if (boxKey) AsyncStorage.setItem(boxKey, JSON.stringify(outbox.current)).catch(() => {});
  }, [boxKey]);

  // sends one operation; for saves, reports how many records went through before an error
  const send = useCallback(async (o: Op): Promise<{ error: any; done: number }> => {
    if (o.op === 'remove') { const { error } = await supabase.from(TABLE[o.kind]).delete().eq('id', o.id); return { error, done: 0 }; }
    for (let i = 0; i < o.recs.length; i += CHUNK) {
      const { error } = await supabase.from(TABLE[o.kind]).upsert(o.recs.slice(i, i + CHUNK).map((r) => toRow(o.kind, r, uid!)));
      if (error) return { error, done: i };
    }
    return { error: null, done: o.recs.length };
  }, [uid]);

  const flush = useCallback(async () => {
    if (flushing.current || !uid || !outbox.current.length) return;
    flushing.current = true; const failed: string[] = [];
    try {
      while (outbox.current.length) {
        const o = outbox.current[0];
        const r = await send(o);
        if (r.error && isNetworkError(r.error)) { if (o.op === 'save' && r.done) o.recs = o.recs.slice(r.done); setOffline(true); break; }
        outbox.current.shift();
        if (r.error) failed.push(r.error.message);
        saveBox();
      }
      if (!outbox.current.length) setOffline(false);
    } finally { flushing.current = false; saveBox(); }
    if (failed.length) {
      Alert.alert('Some changes were not saved', friendly(failed[0]) + (failed.length > 1 ? ` (and ${failed.length - 1} more)` : ''));
      loadRef.current();
    }
  }, [uid, send, saveBox]);

  // writes now, or queues the write when there is no connection (or older writes are still waiting)
  const write = useCallback(async (o: Op, undo: (doneRecs: number) => void): Promise<boolean> => {
    if (outbox.current.length) { outbox.current.push(o); saveBox(); flush(); return true; }
    const r = await send(o);
    if (!r.error) { setOffline(false); return true; }
    if (isNetworkError(r.error)) {
      if (o.op === 'save' && r.done) o.recs = o.recs.slice(r.done);
      outbox.current.push(o); saveBox(); setOffline(true);
      note('No internet — saved on this phone. It will sync automatically.');
      return true;
    }
    undo(r.done);
    Alert.alert(o.op === 'remove' ? 'Not deleted' : 'Not saved', friendly(r.error.message));
    return false;
  }, [send, flush, saveBox]);

  const fetchAll = async (table: string) => {
    const out: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('*').range(from, from + 999);
      if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) break;
    }
    return out;
  };

  const load = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try {
      if (!sRef.current.profile) {
        const cached = await AsyncStorage.getItem(cacheKey).catch(() => null);
        if (cached) commit({ ...EMPTY, ...JSON.parse(cached) });
        const box = await AsyncStorage.getItem(boxKey).catch(() => null);
        outbox.current = box ? JSON.parse(box) : []; setPending(outbox.current.length);
      }
      await flush();
      const [prof, plans, usage, ann, posters, ...lists] = await Promise.all([
        supabase.from('agents').select('*').eq('id', uid).single(),
        supabase.from('plans').select('*').order('sort'),
        supabase.from('usage').select('*').eq('agent_id', uid).eq('month', today().slice(0, 7)).maybeSingle(),
        supabase.from('announcements').select('*').eq('active', true).order('created_at', { ascending: false }).limit(3),
        supabase.from('poster_templates').select('*').eq('active', true),
        ...KINDS.map((k) => fetchAll(TABLE[k]))
      ]);
      if (prof.error) throw prof.error;
      let next: State = { ...EMPTY, profile: profileFrom(prof.data), plans: plans.data || [], usage: usage.data || { scans: 0, whatsapp: 0 }, announcements: ann.data || [], posterTemplates: posters.data || [] } as State;
      KINDS.forEach((k, i) => { (next as any)[k] = (lists[i] as any[]).filter((r) => r.agent_id === uid).map((r) => fromRow(k, r)); });
      for (const o of outbox.current) next = applyOp(next, o); // changes still waiting to be sent
      commit(next); setOffline(false); setLoadFailed(false);
    } catch (e: any) {
      setLoadFailed(true);
      if (isNetworkError(e)) setOffline(true);
      else Alert.alert('Could not load your data', e?.message || '');
    } finally { setLoading(false); }
  }, [uid, cacheKey, boxKey, commit, flush]);
  loadRef.current = load;

  useEffect(() => {
    if (uid) load();
    else { outbox.current = []; setPending(0); setOffline(false); setLoadFailed(false); sRef.current = EMPTY; setS(EMPTY); }
  }, [uid]);

  // retry waiting changes when the app comes back to the front, and every 30 s while any are waiting
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') flush(); });
    return () => sub.remove();
  }, [flush]);
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => flush(), 30000);
    return () => clearInterval(t);
  }, [pending, flush]);

  const saveMany = useCallback(async (kind: Kind, recs: any[]) => {
    if (!uid || !recs.length) return !!uid;
    const before = new Map(sRef.current[kind].map((r) => [r.id, r]));
    update((p) => ({ ...p, [kind]: upsertLocal(p[kind], recs) }));
    return write({ op: 'save', kind, recs: [...recs] }, (done) => {
      const failed = recs.slice(done);
      update((p) => {
        const ids = new Set(failed.map((r) => r.id));
        const list = p[kind].filter((r) => !ids.has(r.id) || before.has(r.id)).map((r) => (ids.has(r.id) ? before.get(r.id) : r));
        return { ...p, [kind]: list };
      });
    });
  }, [uid, update, write]);
  const save = useCallback((kind: Kind, rec: any) => saveMany(kind, [rec]), [saveMany]);

  const remove = useCallback(async (kind: Kind, id: string) => {
    if (!uid) return false;
    const snapshot = sRef.current;
    update((p) => removeLocal(p, kind, id));
    return write({ op: 'remove', kind, id }, () => commit(snapshot));
  }, [uid, update, write, commit]);

  const saveProfile = useCallback(async (patch: any) => {
    if (!uid) return false;
    update((p) => ({ ...p, profile: { ...p.profile, ...patch } }));
    const row: any = {}; for (const [k, v] of Object.entries(patch)) row[snake(k)] = v;
    const { error } = await supabase.from('agents').update(row).eq('id', uid);
    if (error) { Alert.alert('Not saved', isNetworkError(error) ? 'No internet connection. Profile and settings changes need a connection.' : error.message); return false; }
    return true;
  }, [uid, update]);

  const api = useMemo(() => {
    const byId = (kind: Kind, id: string) => s[kind].find((r) => r.id === id);
    const plan = s.plans.find((p) => p.code === s.profile?.plan);
    const active = s.profile ? s.profile.status === 'active' && new Date(s.profile.planExpiresAt) > new Date() : false;
    return {
      ...s, session, uid, loading, loadFailed, offline, pending, load, flush, save, saveMany, remove, saveProfile, byId, plan, active,
      custName: (id: string) => byId('customers', id)?.name || 'Unknown client',
      agentName: (id: string) => (!id || id === 'self' ? 'Self' : byId('subAgents', id)?.name || 'Self'),
      agentOpts: () => [['self', `Self (${s.profile?.name || 'you'})`], ...s.subAgents.map((a) => [a.id, a.name])],
      setDraft: (d: any) => { draft.current = d; },
      takeDraft: () => { const d = draft.current; draft.current = null; return d; },
      setUsage: (u: any) => update((p) => ({ ...p, usage: { ...p.usage, ...u } })),
      signOut: async () => { await supabase.auth.signOut(); }
    };
  }, [s, session, uid, loading, loadFailed, offline, pending, load, flush, save, saveMany, remove, saveProfile, update]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
