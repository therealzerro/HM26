/**
 * OPEN-TIMES-1 (Ledger 12/19 5:25 AM): THE ONE CLOCK FILE. When each board opens, to Pro and to Free, Eastern time. Every part reads it: app, site, join page,
 * record, console, emails, captions, briefs, reels. __tests__/openTimes.test.ts fails on an opening time typed anywhere else.
 * The database holds the numbers to the same table (public.board_opens_at); the test reads the two side by side.
 * TWO COPIES, BYTE FOR BYTE: constants/openTimes.ts (the member build may not import supabase/) and supabase/functions/_shared/openTimes.ts. No import here.
 */
export type OpenScope = 'allday' | 'midday' | 'evening';
export type OpenTier = 'pro' | 'free';
export interface OpenAt { dayOffset: number; hour: number; minute: number }
export const OPEN_TIMES: Record<OpenTier, Record<OpenScope, OpenAt>> = {
  pro: { allday: { dayOffset: 0, hour: 8, minute: 30 }, midday: { dayOffset: 0, hour: 8, minute: 30 }, evening: { dayOffset: 0, hour: 8, minute: 30 } },
  free: { allday: { dayOffset: 0, hour: 9, minute: 30 }, midday: { dayOffset: 0, hour: 17, minute: 0 }, evening: { dayOffset: 1, hour: 9, minute: 30 } },
};

const SC: readonly OpenScope[] = ['allday', 'midday', 'evening'];
const each = <T>(f: (s: OpenScope) => T) => Object.fromEntries(SC.map(s => [s, f(s)])) as Record<OpenScope, T>;
export const clockText = (hour: number, minute: number) => `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
/** Pro's three boards open together. */
export const PRO_BY = { hour: OPEN_TIMES.pro.allday.hour, minute: OPEN_TIMES.pro.allday.minute } as const;
export const PRO_BY_MINUTES = PRO_BY.hour * 60 + PRO_BY.minute;
/** "8:30 AM" */
export const PRO_TIME = clockText(PRO_BY.hour, PRO_BY.minute);
/** "9:30 AM", "5:00 PM", "9:30 AM" (Evening: the next day) */
export const FREE_TIME: Record<OpenScope, string> = each(s => clockText(OPEN_TIMES.free[s].hour, OPEN_TIMES.free[s].minute));
/** Minutes after midnight Eastern on the day it opens. */
export const FREE_MINUTES: Record<OpenScope, number> = each(s => OPEN_TIMES.free[s].hour * 60 + OPEN_TIMES.free[s].minute);
export const FREE_NEXT_DAY: Record<OpenScope, boolean> = each(s => OPEN_TIMES.free[s].dayOffset > 0);

const etOffset = (at: Date): number => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map(x => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at.getTime()) / 60000);
};
/** The instant (ms) the board of `date` opens to a tier. An unknown board never opens. */
export function opensAt(tier: OpenTier, date: string, scope: OpenScope): number {
  const r = OPEN_TIMES[tier]?.[scope];
  if (!r) return 8.64e15;
  const [y, m, d] = date.split('-').map(Number), wall = Date.UTC(y, m - 1, d + r.dayOffset, r.hour, r.minute);
  const t = wall - etOffset(new Date(wall)) * 60000;              // two passes settle the offset across a clock change
  return wall - etOffset(new Date(t)) * 60000;
}
export const isOpenTo = (tier: OpenTier, date: string, scope: OpenScope, nowMs: number): boolean => nowMs >= opensAt(tier, date, scope);

/** OPS-ALERTS-1 (the operator's times, Ledger 12/19 9:42 AM): when the checks for his own alerts are due, Eastern. The database holds the same (public.ops_alert_at). */
export type AlertTime = 'boards' | 'reels' | 'digest';
export const ALERT_TIMES: Record<AlertTime, { hour: number; minute: number }> = { boards: { hour: 7, minute: 0 }, reels: { hour: 8, minute: 20 }, digest: { hour: 21, minute: 0 } };
export const ALERT_TEXT: Record<AlertTime, string> = { boards: clockText(ALERT_TIMES.boards.hour, ALERT_TIMES.boards.minute), reels: clockText(ALERT_TIMES.reels.hour, ALERT_TIMES.reels.minute), digest: clockText(ALERT_TIMES.digest.hour, ALERT_TIMES.digest.minute) };
