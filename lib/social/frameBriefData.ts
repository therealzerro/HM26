/**
 * BRIEF-2: the reads behind the two framed briefs. One rule above all: the Member brief never RECEIVES a digit of today's boards.
 *   - all three of today's boards (OPEN-TIMES-1: they open in the app): the read asks for the six scores alone (a path into the stored board), so no digit leaves the database;
 *   - yesterday's board that has not opened to Free: the draws are public, so the read asks which PLACES (ranks) fit them. Back come ranks,
 *     never a number; coveredTiles() then drops the ranks too.
 * Which board is yesterday's best, and what is open, is lib/bestBoard.ts. Nothing is written.
 */
import { bestDay, type BestDay } from '@/lib/bestBoard';
import { freeReleased } from '@/lib/memberClock';
import type { BoardRow, MatchRow, ResultRow, Scope } from '@/lib/memberData';
import { STREAMS } from '@/site/streams';
import { findTripleBoard } from './briefResolve';
import type { CoveredPick, FrameBriefData, FrameTier, OpenPick } from './frameBrief';

export type Read = (path: string) => Promise<any[]>;
export const ALL: readonly Scope[] = ['midday', 'evening', 'allday'];
const digits = (x: unknown) => String(x ?? '').replace(/\D/g, ''), sorted = (x: unknown) => digits(x).split('').sort().join('');
const num = (x: unknown) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const live = 'deleted_at=is.null&or=(mode.is.null,mode.neq.zk30)&order=updated_at_et.desc&limit=60';
const newest = (rows: any[]) => { const by = new Map<Scope, any>(); for (const r of rows) if (!by.has(r.scope)) by.set(r.scope, r); return by; };

async function openBoards(read: Read, day: string, scopes: readonly Scope[]): Promise<Map<Scope, OpenPick[]>> {
  if (!scopes.length) return new Map();
  const rows = newest(await read(`/rest/v1/slate_snapshots?select=scope,updated_at_et,top_k_straights_json&slate_date=eq.${day}&scope=in.(${scopes.join(',')})&${live}`));
  return new Map([...rows].map(([s, r]) => [s, (typeof r.top_k_straights_json === 'string' ? JSON.parse(r.top_k_straights_json) : r.top_k_straights_json ?? []).slice(0, 6)
    .map((p: any): OpenPick => ({ digits: digits(p.bestOrder ?? p.combo), set: sorted(p.comboSet), score: num(p.energy) }))]));
}
async function coveredBoards(read: Read, day: string, scopes: readonly Scope[]): Promise<Map<Scope, CoveredPick[]>> {
  if (!scopes.length) return new Map();
  const six = [0, 1, 2, 3, 4, 5], path = six.map(i => `s${i}:top_k_straights_json->${i}->energy`).join(',').replace(/>/g, '%3E');
  const rows = newest(await read(`/rest/v1/slate_snapshots?select=scope,updated_at_et,${path}&slate_date=eq.${day}&scope=in.(${scopes.join(',')})&${live}`));
  return new Map([...rows].map(([s, r]) => [s, six.filter(i => r[`s${i}`] != null).map(i => ({ score: num(r[`s${i}`]) }))]));
}

/** One open board against the day's draws, as the app's own match rows. */
export function openMatches(day: string, scope: Scope, picks: readonly OpenPick[], draws: readonly ResultRow[]): MatchRow[] {
  return picks.flatMap((p, i) => draws.filter(d => (scope === 'allday' || d.session === scope) && sorted(d.result_digits) === p.set)
    .map((d): MatchRow => ({ slate_date: day, scope, rank: i + 1, posted_order: p.digits, jurisdiction: d.jurisdiction, session: d.session, result_digits: d.result_digits, match_type: d.result_digits === p.digits ? 'straight' : 'box' })));
}
/** A covered board: which of its six fit the draws, and how. `posted_order` holds a mark that keeps one number's rows together, not a number. */
async function coveredMatches(read: Read, day: string, scope: Scope, draws: readonly ResultRow[]): Promise<MatchRow[]> {
  const mine = draws.filter(d => scope === 'allday' || d.session === scope); if (!mine.length) return [];
  const list = (xs: string[]) => encodeURIComponent([...new Set(xs)].map(x => `"${x}"`).join(',')), at = `/rest/v1/adaptive_tracking?select=rank&slate_date=eq.${day}&scope=eq.${scope}&limit=1000`;
  const [box, exact] = await Promise.all([read(`${at}&combo_set=in.(${list(mine.map(d => `{${sorted(d.result_digits).split('').join(',')}}`))})`), read(`${at}&posted_order=in.(${list(mine.map(d => d.result_digits))})`)]);
  const straight = new Set(exact.map(r => r.rank));
  return [...new Set([...box, ...exact].map(r => r.rank as number))].map((rank): MatchRow => ({ slate_date: day, scope, rank: null, posted_order: `tile ${rank}`, jurisdiction: '', session: scope === 'midday' ? 'midday' : 'evening', result_digits: '', match_type: straight.has(rank) ? 'straight' : 'box' }));
}

async function gradedDay(read: Read, day: string, today: string, tier: FrameTier, now: number): Promise<BestDay | null> {
  const open = ALL.filter(s => tier === 'pro' || freeReleased(s, day, now)), shut = ALL.filter(s => !open.includes(s));
  const [boards, rows] = await Promise.all([openBoards(read, day, open), read(`/rest/v1/histories?select=jurisdiction,session,result_digits&date_et=eq.${day}&jurisdiction=not.is.null&session=in.(midday,evening)&order=id&limit=1000`)]);
  const draws = rows.filter(r => /^\d{3}$/.test(r.result_digits) && STREAMS.some(s => s.code === r.jurisdiction)).map((r): ResultRow => ({ date_et: day, jurisdiction: r.jurisdiction, game: null, session: r.session, result_digits: r.result_digits, comboset_sorted: '' }));
  const hid = (await Promise.all(shut.map(s => coveredMatches(read, day, s, draws)))).flat();
  return bestDay(day, today, {
    boards: [...boards].flatMap(([scope, picks]) => picks.map((p, i) => ({ slate_date: day, scope, rank: i + 1, posted_order: p.digits, combo_set: p.set, energy_score: p.score } as unknown as BoardRow))),
    matches: [...[...boards].flatMap(([scope, picks]) => openMatches(day, scope, picks, draws)), ...hid], results: draws,
  }, null, { pro: tier === 'pro', now });
}

const back = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
export async function fetchFrameBrief(read: Read, tier: FrameTier, today: string, now: number): Promise<FrameBriefData> {
  const open: readonly Scope[] = tier === 'pro' ? ALL : [], shut = ALL.filter(s => !open.includes(s));
  const [boards, covered, y] = await Promise.all([openBoards(read, today, open), coveredBoards(read, today, shut), gradedDay(read, back(today, 1), today, tier, now)]);
  if (tier === 'pro') {
    const three = Object.fromEntries(ALL.map(s => [s, (boards.get(s) ?? []).map(p => ({ comboSet: p.set, bestOrder: p.digits }))])) as Parameters<typeof findTripleBoard>[0];
    const all3 = new Set(findTripleBoard(three).map(t => digits(t.digits)));
    for (const picks of boards.values()) for (const p of picks) if (all3.has(p.digits)) p.triple = true;
  }
  return {
    tier, date: today,
    boards: ALL.flatMap((scope): FrameBriefData['boards'] => boards.has(scope) ? [{ scope, covered: false, picks: boards.get(scope)! }] : covered.has(scope) ? [{ scope, covered: true, picks: covered.get(scope)! }] : []),
    best: y ?? await gradedDay(read, back(today, 2), today, tier, now),   // yesterday is not graded in full: the day before, under its own name (Home's rule)
  };
}
