// Daily posting schedule v3 (ROUTES-1, 2026-12-19; v2 was MKT-106, v1 the
// operator's 2026-08-02 schedule) — STRUCTURED MIRROR of
// assets/marketing/POSTING_SCHEDULE.txt, which remains canonical for the
// reasoning prose. This module is the ONE data source for both renderings:
// the captions PDF's page-1 schedule card (scripts/render-captions-pdf.ts)
// and the Admin → Reels panel (components/admin/ReelsView.tsx). When the
// schedule changes, update the txt and this file together — nothing else.
//
// Kinds are plain strings (not ReelKind) so this stays importable from both
// the RN app and node-side scripts without dragging either's dependencies.
import { FREE_TIME, PRO_TIME } from './openTimes';

export interface ScheduleSession {
  /** Wall-clock ET, e.g. "1:00 PM". All times in this system are Eastern. */
  time: string;
  title: string;
  /** Reel kinds in POSTING ORDER — order is load-bearing (brand line / contrast pair). */
  kinds: string[];
  /** One short operational line. Prose reasoning lives in POSTING_SCHEDULE.txt. */
  note?: string;
  /** Hard deadline, rendered prominently. */
  deadline?: string;
  /** Day of week this session exists on (0 = Sunday); absent = every day. */
  onlyDow?: number;
}

export const POSTING_SESSIONS: ScheduleSession[] = [
  // v3 (ROUTES-1, Ledger 2026-12-19 1:20 and 2:10 AM ET): where he really posts each reel. The map of kinds to places is
  // lib/social/postLink.ts; the tests hold this list to it. The Buffer slots are in lib/social/bufferPlan.ts.
  {
    time: PRO_TIME, title: 'Pro group · by hand · ALWAYS FIRST',
    kinds: ['allday_pro', 'midday_pro', 'evening_pro', 'verify'],
    note: 'Pro brief first, then the Pro reels. Boards before receipts. verify posts in the Pro room (full precision) and then in the Free room.',
  },
  {
    time: FREE_TIME.allday, title: 'Free group · by hand',
    kinds: ['midday_free', 'record_public'],
    note: 'Member brief, then the covered Midday board, then the track record. Share the track record from the Free group to the groups until the limit.',
    deadline: 'midday_free live before ~12:30 PM ET',
  },
  {
    time: FREE_TIME.allday, title: 'Page · Free All-Day, then the shares',
    kinds: ['allday_free', 'allday_public'],
    note: 'Post the Free All-Day reel on the Page, pin the first comment, then share it from the Page to the groups until the limit. allday_public is a spare for the Page: leave it on a day the Free reel is up.',
  },
  {
    time: '1:00 PM', title: 'Buffer · the track record · Page: the graded board',
    kinds: ['verify_public'],
    note: 'Instagram and YouTube: the track record, each with its own caption. Page: verify_public if it was built.',
  },
  {
    time: FREE_TIME.midday, title: 'Same-day Midday verify · Page and/or Free group',
    kinds: ['verify_midday'],
    note: 'Only on a day with a Midday match. Console → Growth → Reels → Assemble Midday verify (or npm run reel:verify-midday). Page, Free group or both, each with its own caption, then shared on until the limit. Never YouTube.',
  },
  {
    time: '5:30 PM', title: 'Evening · Free group',
    kinds: ['evening_free'],
    deadline: 'live before ~6:30 PM ET — some jurisdictions cut early',
  },
];

/** The sessions that exist on `dayISO` (YYYY-MM-DD). */
export function sessionsFor(dayISO: string): ScheduleSession[] {
  const dow = new Date(dayISO + 'T00:00:00Z').getUTCDay();
  return POSTING_SESSIONS.filter(s => s.onlyDow === undefined || s.onlyDow === dow);
}

export const SCHEDULE_SKIP_ORDER =
  'If a session must drop: ① Public  ② Free All-Day  ③ Verify — NEVER a board ahead of its own draw.';

/** Position of a kind in the day's posting order; unscheduled kinds sort last. */
export function postingOrder(kind: string): number {
  let i = 0;
  for (const s of POSTING_SESSIONS) {
    for (const k of s.kinds) {
      if (k === kind) return i;
      i++;
    }
  }
  return 999;
}
