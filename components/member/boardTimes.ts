/**
 * When a board was set, for the boards that were not there by 8:30 AM (member_board_times). One read, shared by every screen
 * and kept 15 minutes; null until it is in. An older server has no such function: the list is then empty.
 */
import { useEffect, useState } from 'react';
import { getSession } from '@/lib/memberAuth';
import { getBoardTimes, type BoardTime } from '@/lib/memberData';

let kept: { key: string; at: number; rows: Promise<BoardTime[]> } | null = null;
async function read(): Promise<BoardTime[]> {
  const s = await getSession();
  if (!s) return [];
  if (!kept || kept.key !== s.access_token || Date.now() - kept.at > 15 * 60_000) kept = { key: s.access_token, at: Date.now(), rows: getBoardTimes(s).catch(() => []) };
  return kept.rows;
}
export function useBoardTimes(): readonly BoardTime[] | null {
  const [rows, setRows] = useState<readonly BoardTime[] | null>(null);
  useEffect(() => { let live = true; read().then(r => { if (live) setRows(r); }, () => {}); return () => { live = false; }; }, []);
  return rows;
}
