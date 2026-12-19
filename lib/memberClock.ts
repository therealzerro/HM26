/** Days and the release clock, as plain functions: the app and the reel rig (Node) both use them. Import from lib/memberData.ts in the app. */
import { isOpenTo } from '../constants/openTimes';

type Scope = 'allday' | 'midday' | 'evening';
export const SCOPES: readonly Scope[] = ['allday', 'midday', 'evening'];
/** Eastern wall clock of an instant, as minutes since that Eastern midnight, with the Eastern date. */
export function easternClock(nowMs: number): { date: string; minutes: number } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(nowMs));
  const g = (t: string) => p.find(x => x.type === t)?.value ?? '00';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: Number(g('hour')) * 60 + Number(g('minute')) };
}

/** Has `boardDate`'s board opened to this tier? The one clock file (OPEN-TIMES-1); the database holds the numbers to the same table. Display only. */
export const openToMember = (pro: boolean, scope: Scope, boardDate: string, nowMs: number): boolean => isOpenTo(pro ? 'pro' : 'free', boardDate, scope, nowMs);
/** Has the Free release time of `boardDate`'s board passed? Mirrors public.site_board_released. */
export const freeReleased = (scope: Scope, boardDate: string, nowMs: number): boolean => isOpenTo('free', boardDate, scope, nowMs);

export const addDays = (date: string, n: number): string => new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
