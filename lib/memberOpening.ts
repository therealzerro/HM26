/** OPEN-TIMES-1: the plain rules behind a board that has not opened yet. No read, no clock of its own: every function is handed the moment. */
import { opensAt, type OpenTier } from '@/constants/openTimes';
import { addDays, easternClock, openToMember, SCOPES } from '@/lib/memberClock';
import { OPEN_GRACE_MS, type BoardState, type Scope } from '@/lib/memberData';

export const tierOf = (pro: boolean): OpenTier => (pro ? 'pro' : 'free');
/** The first board of `day` to open to this tier: what the countdown runs to. */
export const firstOpening = (pro: boolean, day: string): number => Math.min(...SCOPES.map(s => opensAt(tierOf(pro), day, s)));
/** The next moment any board opens to this tier, after `nowMs`. Yesterday's Evening board is one of them for Free. */
export function nextOpening(pro: boolean, nowMs: number): number {
  const today = easternClock(nowMs).date;
  return Math.min(...[-1, 0, 1].flatMap(n => SCOPES.map(s => opensAt(tierOf(pro), addDays(today, n), s))).filter(t => t > nowMs));
}
/**
 * Does the countdown stand in for this board? Any of the three for Pro; for Free the All-Day board, the one that opens to Free in the morning (Midday and
 * Evening keep the Pro frame). Not when the server says no board can come any more.
 */
export function showsOpening(st: BoardState | null | undefined, waiting: 'before' | 'notYet' | 'noBoard' | null, scope: Scope, pro: boolean, day: string, nowMs: number): boolean {
  if (st?.kind !== 'covered' || waiting === 'noBoard' || (!pro && scope !== 'allday')) return false;
  const at = opensAt(tierOf(pro), day, scope);
  return nowMs < at || (waiting === 'before' && nowMs < at + OPEN_GRACE_MS);
}
/** "1:02:09", "12:05", "0:09" */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
/** Whole minutes since today's board opened to this tier; null before it, and for any day but today. */
export function agoMinutes(pro: boolean, day: string, scope: Scope, nowMs: number): number | null {
  if (day !== easternClock(nowMs).date || !openToMember(pro, scope, day, nowMs)) return null;
  return Math.floor((nowMs - opensAt(tierOf(pro), day, scope)) / 60_000);
}
