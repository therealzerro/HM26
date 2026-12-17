/**
 * postingAlert — MKT-96 (Ledger ruling R10, 2026-12-12): the posting alert.
 * Both alerts start at 10:00 AM ET (operator, 2026-12-17, REELS-TIMER-1; before: 9:15 and 9:30). Nothing shows before it.
 *
 * Pure logic, no React and no native module, so it runs under jest:
 *   - what counts as "handed off today" (any reel marked posted, any logged
 *     social post) and "Pro posted today" (the MKT-86 E2 test, unchanged);
 *   - which alert to show at a given ET minute;
 *   - the exact instants of the next 10:00 AM ET (DST-proof — computed through
 *     Intl, never by adding a fixed UTC offset);
 *   - the calendar file (.ics) that puts a daily 10:00 ET alarm on the phone.
 *
 * A REMINDER, nothing more: nothing here posts, schedules a post, or runs on a
 * server (OPS-01 stands — the reminder lives on the operator's device).
 */

export const ALERT_MINUTES_ET = 10 * 60; // 10:00 ET — nothing handed off at all
export const PRO_CUTOFF_MINUTES_ET = 10 * 60; // 10:00 ET — MKT-86 E2, Pro room not fed
export const ET_ZONE = 'America/New_York';

export const REMINDER_TITLE = 'Post Pro + Free';
export const REMINDER_BODY = 'Nothing is handed off yet today. Open Admin → Reels.';

export interface ReelPostRow { kind: string; posted_at: string | null }
export interface SocialPostRow { tier: number | null; destination: string | null; created_at: string }

export interface PostingToday {
  /** Anything at all handed off today (any reel marked posted, any logged post). */
  any: boolean;
  /** Something for the Pro room handed off today. */
  pro: boolean;
}

export type AlertKind = 'none' | 'nothing' | 'pro';

function etParts(d: Date): { y: number; mo: number; d: number; h: number; mi: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ET_ZONE, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false,
  }).formatToParts(d);
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return { y: n('year'), mo: n('month'), d: n('day'), h: n('hour') % 24, mi: n('minute') };
}

/** Minutes since midnight in ET. */
export function etMinutes(now: Date = new Date()): number {
  const p = etParts(now);
  return p.h * 60 + p.mi;
}

/** ET calendar day (YYYY-MM-DD) of an instant or an ISO timestamp. */
export function etDay(at: Date | string): string {
  const p = etParts(typeof at === 'string' ? new Date(at) : at);
  return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** What has been handed off on `today` (an ET day), from the two log tables. */
export function evaluatePosting(reels: ReelPostRow[], posts: SocialPostRow[], today: string): PostingToday {
  const reelsToday = reels.filter(r => r.posted_at && etDay(r.posted_at) === today);
  const postsToday = posts.filter(p => p.created_at && etDay(p.created_at) === today);
  const pro =
    reelsToday.some(r => /_pro$/.test(r.kind)) ||
    postsToday.some(p => Number(p.tier) === 4 || /pro/i.test(p.destination ?? ''));
  return { any: reelsToday.length > 0 || postsToday.length > 0, pro };
}

/**
 * Which alert shows. 10:00 ET with nothing handed off → 'nothing' (the zero-day
 * alarm). 10:00 ET with something out but nothing for Pro → 'pro' (MKT-86 E2).
 */
export function alertKind(minutesET: number, posting: PostingToday): AlertKind {
  if (minutesET >= ALERT_MINUTES_ET && !posting.any) return 'nothing';
  if (minutesET >= PRO_CUTOFF_MINUTES_ET && !posting.pro) return 'pro';
  return 'none';
}

/** The instant that reads `hh:mm` on the wall clock in ET on the given ET day. */
export function etWallTime(day: string, minutesET: number): Date {
  const [y, mo, d] = day.split('-').map(Number);
  // Start from the same wall time read as UTC, then correct by the zone offset
  // seen at that instant. Two passes settle it on either side of a DST change.
  let t = Date.UTC(y, mo - 1, d, Math.floor(minutesET / 60), minutesET % 60);
  for (let i = 0; i < 2; i++) {
    const p = etParts(new Date(t));
    const seen = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
    t += Date.UTC(y, mo - 1, d, Math.floor(minutesET / 60), minutesET % 60) - seen;
  }
  return new Date(t);
}

function addDays(day: string, n: number): string {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * The next `count` 10:00 AM ET instants strictly after `now`. `skipToday` drops
 * today's (a hand-off is already logged, so today's reminder is cancelled).
 */
export function nextAlertInstants(now: Date, count: number, skipToday = false): Date[] {
  const out: Date[] = [];
  const today = etDay(now);
  for (let i = 0; out.length < count && i < count + 2; i++) {
    const day = addDays(today, i);
    if (i === 0 && skipToday) continue;
    const at = etWallTime(day, ALERT_MINUTES_ET);
    if (at.getTime() > now.getTime()) out.push(at);
  }
  return out;
}

/**
 * A calendar file with one repeating event: every day 10:00 AM New York time,
 * alarm at the event time. Added once on the phone, it fires with the app
 * closed and the codespace asleep. It cannot know whether a hand-off happened.
 */
export function buildReminderIcs(startDay: string): string {
  const d = startDay.replace(/-/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HitMaster//Posting reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    `TZID:${ET_ZONE}`,
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0500',
    'TZOFFSETTO:-0400',
    'TZNAME:EDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0400',
    'TZOFFSETTO:-0500',
    'TZNAME:EST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    // The same UID as the 9:15 file, so adding this one replaces that event on the phone.
    'UID:hitmaster-posting-reminder-0915@hitmaster',
    `DTSTAMP:${d}T000000Z`,
    `DTSTART;TZID=${ET_ZONE}:${d}T100000`,
    `DTEND;TZID=${ET_ZONE}:${d}T100500`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${REMINDER_TITLE}`,
    'DESCRIPTION:If nothing is handed off yet: open Admin\\, Reels. Minimum day = Pro brief + Free brief + Free All-Day reel.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${REMINDER_TITLE}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
