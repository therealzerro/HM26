/**
 * Boards that came after a draw they cover (Ledger 2026-12-16, 10:35 AM): the reels ask the same one function the apps ask,
 * public.board_after_draw. Every graded board counts in every total, except one that could have been built with its own draw's
 * result (fetchBare). A late board's match is only kept out of what a reel says stood BEFORE a draw (fetchLate).
 * Until the function is on the server the answer is "none", said aloud; any other failure stops the run.
 */
type Get = <T = any>(path: string) => Promise<T>;
interface Row { slate_date: string; scope: string; after_draw: boolean; late_draws: string[]; no_marks: boolean }
/** One key a late draw; with no draw named, the key of a board. */
export const lateKey = (date: string, scope: string, stream?: string | null, session?: string | null): string =>
  stream && session ? `${date}|${scope}|${stream}|${session.toLowerCase()}` : `${date}|${scope}`;
async function ask(get: Get, from: string, to: string): Promise<Row[]> {
  try { return await get<Row[]>(`/rest/v1/rpc/board_after_draw?p_from=${from}&p_to=${to}`); } catch (e) {
    if (!/PGRST202|\b404\b/.test(String((e as Error)?.message ?? e))) throw e;
    console.warn('⚠ board_after_draw is not on the server yet: boards set after a draw are not told apart in this run.');
    return [];
  }
}
/** The draws a board came after, and the boards that came after every draw they cover. */
export const fetchLate = async (get: Get, from: string, to: string): Promise<Set<string>> =>
  new Set((await ask(get, from, to)).flatMap(r => [...(r.after_draw ? [lateKey(r.slate_date, r.scope)] : []), ...r.late_draws.map(d => `${r.slate_date}|${r.scope}|${d}`)]));
/** The boards in no count and with no mark. */
export const fetchBare = async (get: Get, from: string, to: string): Promise<Set<string>> =>
  new Set((await ask(get, from, to)).filter(r => r.no_marks).map(r => lateKey(r.slate_date, r.scope)));
