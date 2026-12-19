/**
 * RECORD-2 Part 6 (Ledger 12/18 10:55 PM): the ways into the Track Record. Each opens a set view; the addresses are made here and read back
 * here, so a screen can neither invent a view nor open one past the member's window (the server and the screen still hold that). Pure.
 */
import type { GaExtra } from '@/constants/analytics';
import type { Scope } from '@/lib/memberData';

export const RECORD_FROM = ['hero', 'yesterday', 'tile', 'marquee', 'row', 'profile', 'results'] as const;
export type RecordFrom = (typeof RECORD_FROM)[number];
export type RecordPeriod = 7 | 30 | 90 | 'all';
export interface RecordView { from: RecordFrom | null; mode: 'all' | 'state'; /** null = the screen's own (30 days) */ period: RecordPeriod; board: 'all' | Scope; day: string | null; number: string | null }

export const recordPath = (v: Partial<RecordView> & { from: RecordFrom }): string => {
  const q = [`from=${v.from}`, `mode=${v.mode ?? 'all'}`, `period=${v.period ?? 30}`, `board=${v.board ?? 'all'}`, ...(v.day ? [`day=${v.day}`] : []), ...(v.day && v.number ? [`n=${v.number}`] : [])];
  return `/track-record?${q.join('&')}`;
};
/** The table, row by row. */
export const RECORD_PATHS = {
  hero: () => recordPath({ from: 'hero', period: 30, board: 'allday' }),
  /** the board is the one shown on the sheet (BEST-BOARD-1) */
  yesterday: (day: string, board: Scope = 'allday') => recordPath({ from: 'yesterday', board, day }),
  tile: (day: string, number: string, board: Scope = 'allday') => recordPath({ from: 'tile', board, day, number }),
  marquee: () => recordPath({ from: 'marquee', period: 7 }),
  row: (states: readonly string[]) => recordPath({ from: 'row', mode: states.length ? 'state' : 'all' }),
  profile: () => recordPath({ from: 'profile' }),
  results: () => recordPath({ from: 'results' }),
} as const;

const one = (v: unknown) => (typeof v === 'string' ? v : '');
/** Anything else in the address is ignored, and the screen opens as it always has. */
export function readRecordPath(q: Record<string, unknown>): RecordView {
  const p = one(q.period), from = one(q.from), board = one(q.board), day = /^\d{4}-\d{2}-\d{2}$/.test(one(q.day)) ? one(q.day) : null;
  return {
    from: (RECORD_FROM as readonly string[]).includes(from) ? (from as RecordFrom) : null, mode: q.mode === 'state' ? 'state' : 'all',
    period: p === 'all' ? 'all' : p === '7' ? 7 : p === '90' ? 90 : 30, board: board === 'allday' || board === 'midday' || board === 'evening' ? board : 'all',
    day, number: day && /^\d{3}$/.test(one(q.n)) ? one(q.n) : null,
  };
}
/** What the count carries: where it was opened from and which view. Nothing of the member. */
export const recordOpen = (v: Pick<RecordView, 'from'>, mode: 'all' | 'state'): GaExtra => ({ ...(v.from ? { from: v.from } : {}), mode });
