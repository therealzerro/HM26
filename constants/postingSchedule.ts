// Daily posting schedule v2 (Ledger work order 2026-12-12, MKT-106; v1 was
// the operator's 2026-08-02 schedule) — STRUCTURED MIRROR of
// assets/marketing/POSTING_SCHEDULE.txt, which remains canonical for the
// reasoning prose. This module is the ONE data source for both renderings:
// the captions PDF's page-1 schedule card (scripts/render-captions-pdf.ts)
// and the Admin → Reels panel (components/admin/ReelsView.tsx). When the
// schedule changes, update the txt and this file together — nothing else.
//
// Kinds are plain strings (not ReelKind) so this stays importable from both
// the RN app and node-side scripts without dragging either's dependencies.

export interface ScheduleSession {
  /** Wall-clock ET, e.g. "8:30 AM". All times in this system are Eastern. */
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
  // v2 (MKT-106, Ledger work order 2026-12-12): groups by hand first, then the
  // Page / Instagram / YouTube posts scheduled in Buffer the same morning. The
  // Buffer slots themselves (kinds per channel, text, limits) live in
  // lib/social/bufferPlan.ts — this list is the day's clock.
  {
    time: '8:30 AM', title: 'Pro group · by hand · ALWAYS FIRST',
    kinds: ['allday_pro', 'midday_pro', 'evening_pro', 'verify'],
    note: 'Pro brief first, then the Pro reels. Boards before receipts. verify posts in the Pro room (full precision) and then in the Free room.',
  },
  {
    time: '8:45 AM', title: 'Free group · by hand',
    kinds: ['allday_free', 'midday_free'],
    note: 'Free brief + Free All-Day reel, then the covered Midday board.',
    deadline: 'midday_free live before ~12:30 PM ET',
  },
  {
    time: '9:30 AM', title: 'Buffer · Page + Instagram · YouTube',
    kinds: ['allday_public'],
    note: 'Page + Instagram: the Free All-Day reel. YouTube: allday_public (Short 1 of 2). Then cross-post the Free reel to outside groups until noon — rotate the list, not the same groups daily. Pin the first comment by hand after each Page reel publishes.',
  },
  {
    time: '1:00 PM', title: 'Buffer · the graded board',
    kinds: ['verify_public', 'record_public'],
    note: 'Page + Instagram: the verify reel — never on a zero-match day, check before scheduling. YouTube: verify_public if it was built, else record_public (Short 2 of 2 — never a third inside 24 hours).',
  },
  {
    time: '4:30 PM', title: 'Same-day midday verify',
    kinds: ['verify_midday'],
    note: 'CONDITIONAL + MANUAL (MKT-62): npm run reel:verify-midday, never reel:daily. Free room by hand; optional Page + Instagram through Buffer after 4:30 PM when it has matches. Never YouTube.',
  },
  {
    time: '5:30 PM', title: 'Evening · Free group',
    kinds: ['evening_free'],
    deadline: 'live before ~6:30 PM ET — some jurisdictions cut early',
  },
  // Ledger ruling 12/12: record_public has no daily Page slot — weekly instead.
  {
    time: '7:00 PM', title: 'SUNDAY · Buffer · the 30-day record', onlyDow: 0,
    kinds: [],
    note: 'Sundays only, alongside the Sunday receipts: record_public to Page + Instagram through Buffer.',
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
