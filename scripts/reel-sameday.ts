// MKT-62 — same-day midday provenance, SHARED between the two consumers of
// the gap: render-verification-reel (burns the timestamp pair into the summary
// band) and publish-reels (writes the same elapsed figure into the caption
// family's {elapsed} slot). One implementation of the join so the caption and
// the pixels cannot drift apart — the MKT-50 middayPosRule divergence is the
// standing lesson on what two copies of one rule do.
//
// MKT-69 (2026-09-02, operator ruling): BOTH MORNING BOARDS. The midday draws
// grade the Midday board AND the All-Day board (allday = ANY draw all day, so
// a midday-session match on it is a same-day match too). The straight the
// free room needs to see sits on whichever board it landed — on 9/2 the
// straight (485 IL) was on All-Day while the first-cut reel showed only
// Midday's two boxes. "The straight is always what's important."
//
// REEL-MIDDAY-1 (Ledger 12/19 3:25 AM ET): he need not mark the two Free reels posted. When both are marked (before the grading), the times are
// the posts', as below. When not, they are the times the two boards were SET, from the stored boards, and the reel says SET, never POSTED.
//
//   PUBLISHED = the LATER marketing_reels.posted_at over the day's midday_free
//               and allday_free rows — the moment BOTH boards were in the free
//               room;
//   GRADED    = max(result_at) over the day's DEDUPED midday-session matched
//               rows in adaptive_tracking across scope ∈ {midday, allday}
//               (scope|combo|state key — the hit-detection clock, never the
//               render clock).
//
// This module is the provenance READ only. The renderer's precondition chain
// (ledger imported / complete / window open / graded — v4.4) stays in the
// renderer: those links decide build-or-abort and are checked before this
// read; publish runs only after a successful render, so it consumes the same
// result and degrades its caption instead of aborting.

export type SamedayBoard = 'midday' | 'allday';
export const SAMEDAY_BOARDS: readonly SamedayBoard[] = ['midday', 'allday'];

export interface BoardTally {
  postedAt: Date;      // that board's free-room post (marketing_reels.posted_at), or when it was set: see `by`
  matches: number;     // deduped midday-session matched rows on this board
  straights: number;   // of those, hit_straight
}

export interface SamedayProvenance {
  by: 'posted' | 'set'; // what `postedAt` and `publishedAt` are the times of
  publishedAt: Date;   // later of the two boards' posts
  gradedAt: Date;
  matches: number;     // deduped midday-session matched rows, BOTH boards
  straights: number;   // of those, hit_straight (both boards)
  boards: Record<SamedayBoard, BoardTally>;
  // which board carries the straight(s) — feeds the caption's structural
  // STRAIGHT lead; null when there is none.
  straightBoard: SamedayBoard | 'both' | null;
}

export type SamedayResult =
  | ({ ok: true } & SamedayProvenance)
  // not marked posted, and no stored board to take the time from.
  | { ok: false; why: 'no-board'; board: SamedayBoard }
  // graded, but zero midday-session matches on either board — an honest zero.
  | { ok: false; why: 'zero-matches' }
  // GRADED ≤ PUBLISHED — provenance inconsistent.
  | { ok: false; why: 'inverted'; publishedAt: Date; gradedAt: Date };

/** The board a results row belongs to, from the row's own text ("… Midday ☀ Drew 123 in GA midday"). null = could not be read. */
export function rowBoard(text: string): 'midday' | 'evening' | 'allday' | null {
  const m = text.match(/(Midday|Evening|All[- ]?Day)[^A-Za-z]*Drew \d{3}\b/);
  return m ? (m[1] === 'Midday' ? 'midday' : m[1] === 'Evening' ? 'evening' : 'allday') : null;
}
/**
 * REEL-OPEN-2 (Ledger 12/18 2:00 PM ET): the same-day reel opens on the best match of the day's MIDDAY board against a midday draw:
 * a straight before a box, else the first. Never the Evening board, never an evening draw, never the All-Day board. null = no reel.
 */
export function samedayOpener<T extends { board: string | null; session: string; straight: boolean }>(rows: readonly T[]): T | null {
  const own = rows.filter(r => r.board === 'midday' && r.session === 'midday');
  return own.find(r => r.straight) ?? own[0] ?? null;
}

type Get = <T>(path: string) => Promise<T>;

/** "8h 33m" — the elapsed gap, whole minutes. */
export function fmtGap(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

export async function fetchSamedayProvenance(get: Get, dateISO: string): Promise<SamedayResult> {
  const posted = await get<Array<{ kind: string; posted_at: string | null; status: string }>>(
    `/rest/v1/marketing_reels?reel_date=eq.${dateISO}&kind=in.(midday_free,allday_free)&select=kind,posted_at,status`,
  );
  const postedAt: Partial<Record<SamedayBoard, Date>> = {};
  for (const b of SAMEDAY_BOARDS) { const row = posted.find(p => p.kind === `${b}_free`); if (row?.posted_at) postedAt[b] = new Date(row.posted_at); }
  const rows = await get<Array<{ scope: string; combo: string; matched_state: string; matched_session: string | null; hit_straight: boolean; result_at: string | null }>>(
    `/rest/v1/adaptive_tracking?slate_date=eq.${dateISO}&scope=in.(midday,allday)&mode=eq.balanced&matched_state=not.is.null&or=(hit_box.eq.true,hit_straight.eq.true)&select=scope,combo,matched_state,matched_session,hit_straight,result_at`,
  );
  const mid = rows.filter(r => (r.matched_session ?? '').toLowerCase() === 'midday');
  const seen = new Set<string>();
  const uniq = mid.filter(r => { const k = `${r.scope}|${r.combo}|${r.matched_state}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const times = uniq.map(r => (r.result_at ? Date.parse(r.result_at) : NaN)).filter(Number.isFinite);
  if (!uniq.length || !times.length) return { ok: false, why: 'zero-matches' };
  const gradedAt = new Date(Math.max(...times));
  const later = () => new Date(Math.max(postedAt.midday!.getTime(), postedAt.allday!.getTime()));
  const by = postedAt.midday && postedAt.allday && later() < gradedAt ? 'posted' : 'set';
  if (by === 'set') {
    const set = await get<Array<{ scope: string; updated_at_et: string | null }>>(`/rest/v1/slate_snapshots?slate_date=eq.${dateISO}&scope=in.(midday,allday)&mode=eq.balanced&deleted_at=is.null&select=scope,updated_at_et&order=updated_at_et.desc`);
    for (const b of SAMEDAY_BOARDS) { const at = set.find(r => r.scope === b)?.updated_at_et; if (!at) return { ok: false, why: 'no-board', board: b }; postedAt[b] = new Date(at); }
  }
  const publishedAt = later();
  if (!(gradedAt.getTime() > publishedAt.getTime())) return { ok: false, why: 'inverted', publishedAt, gradedAt };
  const tally = (b: SamedayBoard): BoardTally => {
    const own = uniq.filter(r => r.scope === b);
    return { postedAt: postedAt[b]!, matches: own.length, straights: own.filter(r => r.hit_straight).length };
  };
  const boards = { midday: tally('midday'), allday: tally('allday') };
  const straightBoard: SamedayProvenance['straightBoard'] =
    boards.midday.straights && boards.allday.straights ? 'both'
    : boards.midday.straights ? 'midday'
    : boards.allday.straights ? 'allday'
    : null;
  return {
    ok: true, by, publishedAt, gradedAt,
    matches: uniq.length, straights: uniq.filter(r => r.hit_straight).length,
    boards, straightBoard,
  };
}
