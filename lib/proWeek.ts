/**
 * ORDER PRO-WEEK-1: the member's Pro week, from member_access.pro_week ({ until } while it runs, { ended } after).
 * Pure: dates only, in Eastern time. No countdown: a weekday and a date, never hours or minutes left.
 */
import { PRO_WEEK_COPY as W } from '@/constants/proWeekCopy';
import { LADDER } from '@/constants/ladder';

export interface ProWeek { until?: string | null; ended?: string | null }
const ET = 'America/New_York';
const dateEt = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: ET });
const monD = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: ET, month: 'short', day: 'numeric' });
const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: ET, weekday: 'long' });
const dayBefore = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);

/** "Pro week: ends Wednesday, Dec 23." while the week runs; null otherwise. */
export function proWeekHeader(w: ProWeek | null | undefined): string | null {
  return w?.until ? W.header.replace('{weekday}', weekday(w.until)).replace('{date}', monD(w.until)) : null;
}
/** Day 6: today (Eastern) is the day before the end date. */
export function isProWeekLastDay(w: ProWeek | null | undefined, todayEt: string): boolean {
  return !!w?.until && dayBefore(dateEt(w.until)) === todayEt;
}
/** Ledger 12/16 11:02 PM A5: today (Eastern) is the week's first day. 7 calendar days (Ledger 11:57 PM): day 7 = the end date. */
export function isProWeekFirstDay(w: ProWeek | null | undefined, todayEt: string): boolean {
  if (!w?.until) return false;
  let d = dateEt(w.until);
  for (let i = 0; i < LADDER.trialDays - 1; i++) d = dayBefore(d);
  return d === todayEt;
}
/** The Pro sheet's one extra line after the week ended; null otherwise. */
export function proWeekEndedLine(w: ProWeek | null | undefined): string | null {
  return w?.ended ? W.ended.replace('{date}', monD(w.ended)) : null;
}

// The last member_access answer, so the header line and the Pro sheet need no call of their own.
let last: ProWeek | null = null;
const listeners: Array<() => void> = [];
export function setProWeek(w: ProWeek | null | undefined): void {
  const next = w && (w.until || w.ended) ? { until: w.until ?? null, ended: w.ended ?? null } : null;
  if (JSON.stringify(next) === JSON.stringify(last)) return;
  last = next;
  listeners.forEach(f => f());
}
export const getProWeek = (): ProWeek | null => last;
export function subscribeProWeek(f: () => void): () => void {
  listeners.push(f);
  return () => { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); };
}
