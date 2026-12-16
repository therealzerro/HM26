/**
 * When a board was set, for the boards that were not there by 8:30 AM (member_board_times). One read, shared by every screen
 * and kept 15 minutes; null until it is in, and when it cannot be read: nothing is then claimed.
 */
import { useEffect, useState } from 'react';
import { getSession } from '@/lib/memberAuth';
import { getBoardTimes, type BoardTime } from '@/lib/memberData';

let kept: { key: string; at: number; rows: Promise<BoardTime[]> } | null = null;
/** Throws when it cannot be read: a screen that claims what Pro saw must not take a failure for "all on time". */
export async function readBoardTimes(): Promise<BoardTime[]> {
  const s = await getSession();
  if (!s) throw new Error('no session');
  if (!kept || kept.key !== s.access_token || Date.now() - kept.at > 15 * 60_000) { kept = { key: s.access_token, at: Date.now(), rows: getBoardTimes(s) }; kept.rows.catch(() => { kept = null; }); }
  return kept.rows;
}
export function useBoardTimes(): readonly BoardTime[] | null {
  const [rows, setRows] = useState<readonly BoardTime[] | null>(null);
  useEffect(() => { let live = true; readBoardTimes().then(r => { if (live) setRows(r); }, () => {}); return () => { live = false; }; }, []);
  return rows;
}
