/**
 * P5 (Ledger 2026-12-15 4:26 PM) — first visit and return. Kept on this browser only, per account, and never sent:
 * the first and last Eastern day the app was opened here, how many days, how many of them before noon, and whether the
 * home-screen line was dismissed. Clearing the browser starts it again. No message anywhere speaks of losing it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BoardRow } from './memberData';

export interface Visits { day: string; prev: string | null; days: number; mornings: number; morning: boolean; homeLineGone: boolean }
const key = (user: string) => `hm:visits:${user}`;
const DAY = /^\d{4}-\d\d-\d\d$/;
const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

export function parseVisits(raw: string | null): Visits | null {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (!v || !DAY.test(v.day) || !(v.prev === null || DAY.test(v.prev)) || !whole(v.days) || !whole(v.mornings)) return null;
    return { day: v.day, prev: v.prev, days: v.days, mornings: v.mornings, morning: v.morning === true, homeLineGone: v.homeLineGone === true };
  } catch { return null; }
}
/** One visit = one Eastern day. A morning = a day the app was opened before noon Eastern. */
export function nextVisits(had: Visits | null, today: string, minutes: number): Visits {
  const am = minutes < 12 * 60;
  if (!had) return { day: today, prev: null, days: 1, mornings: am ? 1 : 0, morning: am, homeLineGone: false };
  if (had.day >= today) return am && !had.morning ? { ...had, morning: true, mornings: had.mornings + 1 } : had;
  return { ...had, day: today, prev: had.day, days: had.days + 1, mornings: had.mornings + (am ? 1 : 0), morning: am };
}
export async function readVisits(user: string): Promise<Visits | null> { try { return parseVisits(await AsyncStorage.getItem(key(user))); } catch { return null; } }
const write = async (user: string, v: Visits) => { try { await AsyncStorage.setItem(key(user), JSON.stringify(v)); } catch { /* private mode: every visit is a first one */ } };
export async function recordVisit(user: string, today: string, minutes: number): Promise<Visits> {
  const had = await readVisits(user), v = nextVisits(had, today, minutes);
  if (v !== had) await write(user, v);
  return v;
}
export async function dismissHomeLine(user: string): Promise<void> { const v = await readVisits(user); if (v) await write(user, { ...v, homeLineGone: true }); }

/**
 * Boards graded since the last day the app was opened here: every board this member may see from that day up to yesterday.
 * That day's own board counts: it was still waiting for its draws. Today's never does. Null = say nothing (a first visit,
 * none, or a gap longer than the days loaded, where the figure would be short).
 */
export function gradedSince(boards: readonly Pick<BoardRow, 'slate_date' | 'scope'>[], prev: string | null, today: string, loadedFrom: string): number | null {
  if (!prev || prev < loadedFrom) return null;
  const n = new Set(boards.filter(b => b.slate_date >= prev && b.slate_date < today).map(b => `${b.slate_date} ${b.scope}`)).size;
  return n || null;
}
/** "Tonight's draws" is true of the All-Day and Evening boards only, and only until an evening match is in. */
export const showFirstLine = (v: Visits | null, scope: string, eveningIn: boolean): boolean => !!v && v.days === 1 && scope !== 'midday' && !eveningIn;
export const showHomeLine = (v: Visits | null, phone: boolean, installed: boolean): boolean => !!v && v.days >= 2 && !v.homeLineGone && phone && !installed;

export const isPhone = (): boolean => typeof navigator !== 'undefined' && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent ?? '');
export const isInstalled = (): boolean => { try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true; } catch { return false; } };
