/**
 * WEBAPP-UI-3 item 8 (Ledger 12/18): when each board opens, said from ONE place. Free's three times are the release clock itself
 * (site/config.ts RELEASE, the mirror of public.site_board_released in the database; the two were read side by side 2026-12-19):
 * All-Day 8:45 AM the same day, Midday 4:30 PM the same day, Evening 8:30 AM the next day. Pro has a board the moment it is stored;
 * 8:30 AM is the latest it is due. Every subscriber line builds its time from here, and names its board: __tests__/openTimes.test.ts
 * fails on a time typed anywhere else.
 */
import { RELEASE, type Scope } from '../site/config';

const clock = (hour: number, minute: number) => `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
export const PRO_BY = { hour: 8, minute: 30 } as const;
export const PRO_BY_MINUTES = PRO_BY.hour * 60 + PRO_BY.minute;
export const PRO_TIME = clock(PRO_BY.hour, PRO_BY.minute);
/** "8:45 AM", "4:30 PM", "8:30 AM" */
export const FREE_TIME: Record<Scope, string> = { allday: clock(RELEASE.allday.hour, RELEASE.allday.minute), midday: clock(RELEASE.midday.hour, RELEASE.midday.minute), evening: clock(RELEASE.evening.hour, RELEASE.evening.minute) };
/** Minutes after midnight Eastern on the day it opens. */
export const FREE_MINUTES: Record<Scope, number> = { allday: RELEASE.allday.hour * 60 + RELEASE.allday.minute, midday: RELEASE.midday.hour * 60 + RELEASE.midday.minute, evening: RELEASE.evening.hour * 60 + RELEASE.evening.minute };
export const FREE_NEXT_DAY: Record<Scope, boolean> = { allday: RELEASE.allday.dayOffset > 0, midday: RELEASE.midday.dayOffset > 0, evening: RELEASE.evening.dayOffset > 0 };
