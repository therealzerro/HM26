/**
 * MKT-108 M5 restore — turns what the member functions return into the shapes the app's
 * own components draw (pure; no read, no write). Shared by the restored member screens.
 */
import type { PickItem } from '@/components/PickCard';
import { STREAMS } from '../site/streams';
import { zk6Score, type BoardRow, type BoardTime, type MatchRow, type Scope } from './memberData';
import { postedAt, postedClock } from './memberMatch';

const streamName = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
export const setOf = (digits: string): string => '{' + digits.split('').sort().join(',') + '}';
export const shapeOf = (digits: string): 'singles' | 'doubles' | 'triples' => { const n = new Set(digits.split('')).size; return n === 3 ? 'singles' : n === 2 ? 'doubles' : 'triples'; };

/** One board number, in the shape the app's card draws. A match of its day is stamped on it (exact order first, then stream). */
/** `times`: the card prints "Posted 7:50 AM" only of a board known to be on time (Ledger 2026-12-16, 10:35 AM). */
export function toPickItem(r: BoardRow, matches: readonly MatchRow[], times: readonly BoardTime[] | null): PickItem {
  const hit = matches.filter(x => x.slate_date === r.slate_date && x.scope === r.scope && x.rank === r.rank)
    .sort((a, b) => (a.match_type === 'straight' ? 0 : 1) - (b.match_type === 'straight' ? 0 : 1) || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session))[0];
  return {
    rank: r.rank, combo: r.posted_order, bestOrder: r.posted_order, comboSet: setOf(r.posted_order), energy: zk6Score(r) ?? 0,
    signals: { BOX: Number(r.signal_box ?? 0), PBURST: Number(r.signal_pburst ?? 0), CO: Number(r.signal_co ?? 0), DGC: Number(r.signal_burst ?? 0) },
    multiplicity: shapeOf(r.posted_order), locked: false, generatedAt: postedClock(r, times) ? (postedAt(r) === Date.parse(r.board_set_at) ? r.board_set_at : new Date(postedAt(r)).toISOString()) : undefined, snapshotScope: r.scope,
    hitType: hit?.match_type, hitState: hit ? streamName(hit.jurisdiction) : undefined, hitSession: hit?.session, hitResult: hit?.result_digits, hitDate: hit ? r.slate_date : undefined,
  };
}

/** The mean ZK6 score of each day's board for one scope, oldest day first (the 30-day line). */
export function scoreSeries(boards: readonly BoardRow[], scope: Scope): number[] {
  const byDay = new Map<string, number[]>();
  for (const b of boards) {
    const v = zk6Score(b);
    if (b.scope !== scope || v == null || v <= 0) continue;
    (byDay.get(b.slate_date) ?? byDay.set(b.slate_date, []).get(b.slate_date)!).push(v);
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, v]) => Math.round(v.reduce((x, y) => x + y, 0) / v.length));
}
