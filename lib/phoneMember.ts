/**
 * The phone app's answers to the member screens' questions, from its own table reads. The rules are in lib/phoneMemberRows.ts.
 * Never in the member web build: it reads tables (lib/supabase.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STREAMS } from '@/site/streams';
import { fetchFromSupabase } from './supabase';
import { addDays, easternClock, MemberDataError } from './memberData';
import { setLocalSource } from './memberSource';
import { boardTimes, coveredScores, historyFrom, matchesFrom, openBoards, tripleAnswer, shownDraw, type DrawRow, type LateBoard, type TrackRow } from './phoneMemberRows';

const HOME_KEY = 'results_home_stream_v1', FOLLOWED_KEY = 'followed_states_v1';
const PAGE = 1000;
let pro = false;

/** PostgREST answers at most 1,000 rows: ask page by page in a fixed order until one is short. */
async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let at = 0; ; at += PAGE) {
    const rows = await fetchFromSupabase<T[]>({ path: `${path}&order=id.asc&limit=${PAGE}&offset=${at}` });
    if (!Array.isArray(rows)) throw new MemberDataError(500);
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}
// One screen asks for the same days more than once (boards, matches, results): keep an answer for half a minute.
const kept = new Map<string, { at: number; rows: Promise<unknown[]> }>();
function once<T>(path: string): Promise<T[]> {
  const k = kept.get(path);
  if (k && Date.now() - k.at < 30_000) return k.rows as Promise<T[]>;
  if (kept.size > 60) kept.clear();
  const rows = all<T>(path); rows.catch(() => kept.delete(path));
  kept.set(path, { at: Date.now(), rows });
  return rows;
}
const tracks = (from: string, to: string) => once<TrackRow>(`/rest/v1/adaptive_tracking?select=slate_date,scope,rank,posted_order,combo_set,created_at,energy_score,signal_box,signal_pburst,signal_co,signal_burst&mode=eq.balanced&posted_order=not.is.null&slate_date=gte.${from}&slate_date=lte.${to}`);
const draws = (from: string, to: string) => once<DrawRow>(`/rest/v1/histories?select=date_et,jurisdiction,game,session,result_digits,comboset_sorted,created_at&jurisdiction=not.is.null&date_et=gte.${from}&date_et=lte.${to}`);

/** The server's list of boards set after a draw. Undefined only where the function does not exist yet; any other failure is a failure. */
const lateBoards = async (from: string, to: string): Promise<LateBoard[] | undefined> => {
  try { return await fetchFromSupabase<LateBoard[]>({ path: `/rest/v1/rpc/board_after_draw?p_from=${from}&p_to=${to}` }); }
  catch (e) { if (/PGRST202|404/.test(String((e as Error)?.message ?? e))) return undefined; throw e; }
};

async function answer(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const now = Date.now(), today = easternClock(now).date, floor = historyFrom(pro, today);
  const from = String(args.p_from ?? ''), to = String(args.p_to ?? ''), lo = from < floor ? floor : from;
  if (fn === 'member_access') return { pro, history_from: floor, signal_checks_left: null, today_et: today };
  if (fn === 'member_boards') return lo > to ? [] : openBoards(await tracks(lo, to), pro, now);
  if (fn === 'member_matches') { if (lo > to) return []; const [t, d, l] = await Promise.all([tracks(lo, to), draws(lo, to), lateBoards(lo, to)]); return matchesFrom(t, d, pro, now, l); }
  if (fn === 'member_results') return (await draws(from, to)).filter(d => shownDraw(d) && (args.p_stream == null || d.jurisdiction === args.p_stream));
  // Asked once, beside the screen's own reads (components/member/boardTimes.ts): the notes arrive after the rows.
  if (fn === 'member_board_times') { const [t, l] = await Promise.all([tracks(floor, today), lateBoards(floor, today)]); return boardTimes(t, l); }
  if (fn === 'member_triple') return tripleAnswer(await tracks(today, today), pro, today, now);
  if (fn === 'member_covered_scores') return coveredScores(await tracks(today, today), pro, today, now);
  if (fn === 'triple_board_days') return fetchFromSupabase<unknown>({ path: '/rest/v1/rpc/triple_board_days' });
  throw new MemberDataError(404);   // a web-only reading: the screens leave it out
}

const known = (c: unknown): c is string => typeof c === 'string' && STREAMS.some(s => s.code === c);
async function home(): Promise<string | null> {
  const mine = await AsyncStorage.getItem(HOME_KEY);
  if (known(mine)) return mine;
  // Not chosen here yet: the first state the member follows.
  try { const f = JSON.parse((await AsyncStorage.getItem(FOLLOWED_KEY)) ?? '[]'); if (!Array.isArray(f)) return null; return f.map(c => STREAMS.find(s => s.code === c || s.covers?.includes(c))?.code).find(known) ?? null; } catch { return null; }
}

/** Put the phone app's answers in place. Called by the phone app's own screens, before they draw. */
export function usePhoneSource(isPro: boolean): void {
  pro = isPro;
  setLocalSource({
    session: { access_token: isPro ? 'phone-pro' : 'phone-free', refresh_token: '', expires_at: Number.MAX_SAFE_INTEGER, user_id: 'phone', email: null },
    answer, home, setHome: code => AsyncStorage.setItem(HOME_KEY, code),
  });
}
