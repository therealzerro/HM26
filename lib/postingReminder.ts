/**
 * postingReminder — MKT-96: the device side of the 10:00 AM ET alert.
 *
 * NATIVE (a build with expo-notifications): the next 14 days each get one local
 * notification at 10:00 AM ET. Every time Admin is open the set is re-laid, and
 * today's is dropped once a hand-off is logged — that is the "cancelled when a
 * hand-off is logged" half of the ruling. No server, no push token.
 *
 * WEB (how the operator reaches Admin today): a browser cannot fire with the
 * tab closed. Two things instead: a browser notification at 10:00 while the tab
 * is open, and a calendar file (lib/postingAlert buildReminderIcs) that puts a
 * daily 10:00 ET alarm on the phone itself.
 */
import { Platform } from 'react-native';
import { storage } from '@/lib/storage';
import { getTodayET } from '@/lib/dateUtils';
import { buildReminderIcs, nextAlertInstants, REMINDER_BODY, REMINDER_TITLE } from '@/lib/postingAlert';

const ENABLED_KEY = 'posting_reminder_enabled_v1';
const ID_PREFIX = 'posting-alert-0915-'; // kept from the 9:15 days: it is how reminders already laid on a device are found and cancelled
const DAYS_AHEAD = 14;
const CHANNEL = 'posting-alert';

export type ReminderSupport = 'native' | 'web-notify' | 'web-calendar-only';

export function reminderSupport(): ReminderSupport {
  if (Platform.OS !== 'web') return 'native';
  return typeof window !== 'undefined' && 'Notification' in window ? 'web-notify' : 'web-calendar-only';
}

export async function isReminderEnabled(): Promise<boolean> {
  try { return (await storage.getItem(ENABLED_KEY)) === '1'; } catch { return false; }
}

async function nativeModule() {
  return import('expo-notifications');
}

/** Ask once, then lay the reminders. Returns false when permission is refused. */
export async function enableReminder(handedOffToday: boolean): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (reminderSupport() !== 'web-notify') return false;
    const perm = window.Notification.permission === 'granted' ? 'granted' : await window.Notification.requestPermission();
    if (perm !== 'granted') return false;
    await storage.setItem(ENABLED_KEY, '1');
    return true;
  }
  const N = await nativeModule();
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  await storage.setItem(ENABLED_KEY, '1');
  await syncReminder(handedOffToday);
  return true;
}

export async function disableReminder(): Promise<void> {
  await storage.setItem(ENABLED_KEY, '0');
  if (Platform.OS === 'web') return;
  const N = await nativeModule();
  const all = await N.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter(n => n.identifier.startsWith(ID_PREFIX)).map(n => N.cancelScheduledNotificationAsync(n.identifier)));
}

/**
 * Re-lay the native reminders: cancel ours, schedule the next 14 at 10:00 ET,
 * leaving today's out when something is already handed off. No-op on web and
 * when the reminder is off. Safe to call often.
 */
export async function syncReminder(handedOffToday: boolean): Promise<number> {
  if (Platform.OS === 'web' || !(await isReminderEnabled())) return 0;
  const N = await nativeModule();
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync(CHANNEL, { name: 'Posting reminder', importance: N.AndroidImportance.HIGH });
  }
  const all = await N.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter(n => n.identifier.startsWith(ID_PREFIX)).map(n => N.cancelScheduledNotificationAsync(n.identifier)));
  const instants = nextAlertInstants(new Date(), DAYS_AHEAD, handedOffToday);
  for (const at of instants) {
    await N.scheduleNotificationAsync({
      identifier: ID_PREFIX + at.toISOString().slice(0, 10),
      content: { title: REMINDER_TITLE, body: REMINDER_BODY, sound: true },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
  return instants.length;
}

/** Web, tab open: one browser notification. The caller decides when (10:00, nothing handed off). */
export function fireWebReminder(): boolean {
  if (Platform.OS !== 'web' || reminderSupport() !== 'web-notify' || window.Notification.permission !== 'granted') return false;
  try { new window.Notification(REMINDER_TITLE, { body: REMINDER_BODY, tag: ID_PREFIX + getTodayET() }); return true; } catch { return false; }
}

/** Web: hand the phone a calendar file with the daily 10:00 ET alarm. */
export function downloadReminderCalendar(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const blob = new Blob([buildReminderIcs(getTodayET())], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hitmaster-posting-reminder.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
