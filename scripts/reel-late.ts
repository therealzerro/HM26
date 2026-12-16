/**
 * Boards set after a draw they cover (Ledger 2026-12-16, 1b and 1e): the reels ask the same one function the apps ask,
 * public.board_after_draw. A match whose draw the board came after is in no reel's count, caption or featured number.
 * Until the function is on the server the answer is "none", said aloud; any other failure stops the run.
 */
type Get = <T = any>(path: string) => Promise<T>;
/** One key a late draw; with no draw named, the key of a board that came after every draw it covers. */
export const lateKey = (date: string, scope: string, stream?: string | null, session?: string | null): string =>
  stream && session ? `${date}|${scope}|${stream}|${session.toLowerCase()}` : `${date}|${scope}`;
export async function fetchLate(get: Get, from: string, to: string): Promise<Set<string>> {
  try {
    const rows = await get<{ slate_date: string; scope: string; after_draw: boolean; late_draws: string[] }[]>(`/rest/v1/rpc/board_after_draw?p_from=${from}&p_to=${to}`);
    return new Set(rows.flatMap(r => [...(r.after_draw ? [lateKey(r.slate_date, r.scope)] : []), ...r.late_draws.map(d => `${r.slate_date}|${r.scope}|${d}`)]));
  } catch (e) {
    if (!/PGRST202|\b404\b/.test(String((e as Error)?.message ?? e))) throw e;
    console.warn('⚠ board_after_draw is not on the server yet: boards set after a draw are not told apart in this run.');
    return new Set();
  }
}
