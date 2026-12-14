/**
 * MKT-107 — compare what the lottery's page says with the rows we hold.
 *
 * A (date, session) slot is VERIFIED only when the set of results on the
 * lottery's page equals the set of rows we hold for it (several streams draw
 * more than once inside one of our sessions, so both sides are multisets).
 * Anything else is reported and left untouched.
 */
import type { Bucket, ParsedDraw } from './parsePaste';

export interface HistoryRow { id: string; date_et: string; session: Bucket; result_digits: string; source: string | null; verified_at: string | null; discrepancy: string | null }
export type SlotStatus = 'match' | 'mismatch' | 'not_on_our_record' | 'not_in_paste' | 'session_differs';
export interface Slot { date: string; session: Bucket; status: SlotStatus; ours: string[]; theirs: string[]; ids: string[]; alreadyVerified: boolean }
export interface Diff {
  slots: Slot[]; verifyIds: string[];
  counts: Record<SlotStatus, number>;
  unassigned: ParsedDraw[];          // read from the paste, but with no draw name we could place
  range: [string, string] | null;
}

const sorted = (a: string[]) => [...a].sort();
const same = (a: string[], b: string[]) => a.length === b.length && sorted(a).every((x, i) => x === sorted(b)[i]);
const SESSIONS: Bucket[] = ['midday', 'evening'];

export function diffPaste(parsed: ParsedDraw[], history: HistoryRow[]): Diff {
  const counts: Record<SlotStatus, number> = { match: 0, mismatch: 0, not_on_our_record: 0, not_in_paste: 0, session_differs: 0 };
  if (!parsed.length) return { slots: [], verifyIds: [], counts, unassigned: [], range: null };
  const dates = sorted([...new Set(parsed.map(p => p.date))]);
  const range: [string, string] = [dates[0], dates[dates.length - 1]];
  const inRange = history.filter(h => h.date_et >= range[0] && h.date_et <= range[1]);
  const allDates = sorted([...new Set([...dates, ...inRange.map(h => h.date_et)])]);
  const slots: Slot[] = [];
  const unassigned: ParsedDraw[] = [];

  for (const date of allDates) {
    const oursDay = inRange.filter(h => h.date_et === date);
    const theirsDay = parsed.filter(p => p.date === date);
    const loose = theirsDay.filter(p => !p.bucket);
    // A draw with no name on the page can only be placed when the whole day agrees.
    if (loose.length) {
      if (theirsDay.length && same(theirsDay.map(p => p.digits), oursDay.map(h => h.result_digits))) {
        for (const session of SESSIONS) {
          const o = oursDay.filter(h => h.session === session);
          if (o.length) slots.push({ date, session, status: 'match', ours: o.map(h => h.result_digits), theirs: o.map(h => h.result_digits), ids: o.map(h => h.id), alreadyVerified: o.every(h => !!h.verified_at) });
        }
      } else {
        unassigned.push(...loose);
        for (const session of SESSIONS) {
          const o = oursDay.filter(h => h.session === session);
          if (o.length) slots.push({ date, session, status: 'mismatch', ours: o.map(h => h.result_digits), theirs: theirsDay.map(p => p.digits), ids: o.map(h => h.id), alreadyVerified: false });
        }
      }
      continue;
    }
    const daySame = same(theirsDay.map(p => p.digits), oursDay.map(h => h.result_digits));
    for (const session of SESSIONS) {
      const o = oursDay.filter(h => h.session === session);
      const t = theirsDay.filter(p => p.bucket === session);
      if (!o.length && !t.length) continue;
      const status: SlotStatus = !o.length ? 'not_on_our_record' : !t.length ? (daySame ? 'session_differs' : 'not_in_paste')
        : same(o.map(h => h.result_digits), t.map(p => p.digits)) ? 'match' : daySame ? 'session_differs' : 'mismatch';
      slots.push({ date, session, status, ours: o.map(h => h.result_digits), theirs: t.map(p => p.digits), ids: o.map(h => h.id), alreadyVerified: o.length > 0 && o.every(h => !!h.verified_at) });
    }
  }
  for (const s of slots) counts[s.status]++;
  const verifyIds = slots.filter(s => s.status === 'match' && !s.alreadyVerified).flatMap(s => s.ids);
  return { slots, verifyIds, counts, unassigned, range };
}

/**
 * "Verified through": the latest date such that every row we hold from the
 * 30 days ending there is verified. Null until a full 30-day run exists.
 */
export function verifiedThrough(history: HistoryRow[], days = 30): string | null {
  const byDate = new Map<string, boolean>();
  for (const h of history) byDate.set(h.date_et, (byDate.get(h.date_et) ?? true) && !!h.verified_at);
  const dates = [...byDate.keys()].sort().reverse();
  for (const end of dates) {
    const start = new Date(Date.parse(end + 'T12:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10);
    const window = dates.filter(d => d >= start && d <= end);
    if (window.length && window.every(d => byDate.get(d)) && dates.some(d => d <= start)) return end;
  }
  return null;
}
