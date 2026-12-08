// Due alerts on this phone: a 9 am notification on days when a premium or renewal is due.
// These are local notifications scheduled on the phone, so they need no Firebase / push server and work offline.
// What each alert says is decided by alertPlan() in domain.ts (unit-tested); this file only schedules it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { alertPlan } from './domain';

const KEY = 'pd_alerts'; // 'on' | 'off'; missing = the agent has not chosen yet
const CHANNEL = 'dues';
export type AlertPref = 'on' | 'off' | null;
let latest: { policies: any[]; nameOf: (id: string) => string } | null = null; // the signed-in agent's records, for setAlerts

// show the alert even while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

export const getAlertPref = async (): Promise<AlertPref> => ((await AsyncStorage.getItem(KEY)) as AlertPref) || null;

/** Turns alerts on (asks for permission: Android 13+ and iPhone show a system prompt) or off. Returns the result. */
export async function setAlerts(on: boolean): Promise<boolean> {
  if (on) {
    const p = await Notifications.requestPermissionsAsync();
    if (!p.granted) { await AsyncStorage.setItem(KEY, 'off'); return false; }
  }
  await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  if (!on) await cancelAlerts();
  else if (latest) await scheduleAlerts(latest.policies, latest.nameOf).catch(() => {}); // plan the week straight away
  return on;
}

export const cancelAlerts = () => Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});

/** Replaces the scheduled alerts with ones for the next 7 days, from the current records. */
export async function scheduleAlerts(policies: any[], nameOf: (id: string) => string) {
  if (Platform.OS === 'web' || (await getAlertPref()) !== 'on') return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android') {
    // details (customer names, amounts) stay hidden on a locked screen
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Premiums and renewals due', importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE
    });
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = Date.now();
  for (const a of alertPlan(policies, nameOf)) {
    const [y, m, d] = a.date.split('-').map(Number);
    const at = new Date(y, m - 1, d, 9, 0, 0); // 9 am phone time
    if (at.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: a.title, body: a.body, data: { url: '/renewals' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL }
    });
  }
}

/**
 * Keeps the alerts in step with the records while signed in, clears them on sign-out, and opens
 * Renewals when an alert is tapped. Used once, in the root layout.
 */
export function useDueAlerts(st: any, ready: boolean) {
  const signedOut = st.session === null;
  useEffect(() => {
    if (signedOut) { latest = null; cancelAlerts(); return; }
    if (!ready) return;
    const names = new Map<string, string>(st.customers.map((c: any) => [c.id, c.name]));
    latest = { policies: st.policies, nameOf: (id) => names.get(id) || '' };
    const t = setTimeout(() => { if (latest) scheduleAlerts(latest.policies, latest.nameOf).catch(() => {}); }, 1500); // after edits settle
    return () => clearTimeout(t);
  }, [signedOut, ready, st.policies, st.customers]);

  const tapped = Notifications.useLastNotificationResponse();
  const handled = useRef('');
  useEffect(() => {
    if (!ready || !tapped) return;
    const id = tapped.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    Notifications.clearLastNotificationResponse(); // so it does not open again on the next start
    const url = tapped.notification.request.content.data?.url;
    if (url === '/renewals') router.push('/renewals');
  }, [tapped, ready]);
}
