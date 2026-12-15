/**
 * MKT-108 M5 — "My numbers" (the member Number Book). The list lives on the
 * member's own device, keyed by their account, as the classic Number Book's did.
 * Nothing here reads a board: adding a board's numbers is done from rows the
 * server already served this member (lib/memberData.ts).
 * Pure except load/save.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ResultRow } from './memberData';

export interface MyNumber { digits: string; note: string; added: string; /** Number Book star (restore step 6); kept only when set. */ starred?: true }
export const MAX_NUMBERS = 200;
export const MAX_NOTE = 60;
const key = (userId: string) => `hm:my-numbers:${userId}`;
const DIGITS = /^[0-9]{3}$/;

/** Whatever was stored, made safe: only well-formed entries, no duplicates, capped. */
export function parseList(raw: string | null): MyNumber[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? '[]'); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>(); const out: MyNumber[] = [];
  for (const x of v as any[]) {
    if (!x || typeof x.digits !== 'string' || !DIGITS.test(x.digits) || seen.has(x.digits)) continue;
    seen.add(x.digits);
    out.push({ digits: x.digits, note: typeof x.note === 'string' ? x.note.slice(0, MAX_NOTE) : '', added: typeof x.added === 'string' ? x.added : '', ...(x.starred === true ? { starred: true as const } : {}) });
    if (out.length >= MAX_NUMBERS) break;
  }
  return out;
}
/** Add numbers (newest first). Already-listed and malformed ones are skipped. Returns the new list and how many were added. */
export function addNumbers(list: readonly MyNumber[], digits: readonly string[], today: string, note = ''): { list: MyNumber[]; added: number } {
  const have = new Set(list.map(x => x.digits)); const fresh: MyNumber[] = [];
  for (const d of digits) {
    if (!DIGITS.test(d) || have.has(d) || list.length + fresh.length >= MAX_NUMBERS) continue;
    have.add(d); fresh.push({ digits: d, note: note.slice(0, MAX_NOTE), added: today });
  }
  return { list: [...fresh, ...list], added: fresh.length };
}
export const removeNumber = (list: readonly MyNumber[], digits: string): MyNumber[] => list.filter(x => x.digits !== digits);

const sorted = (d: string) => d.split('').sort().join('');
/** The draws of one stream in which this number came up, newest first: in exact order, or in any order. */
export function drawsFor(digits: string, results: readonly ResultRow[]): { row: ResultRow; exact: boolean }[] {
  const s = sorted(digits);
  return results.filter(r => sorted(r.result_digits) === s).map(row => ({ row, exact: row.result_digits === digits }))
    .sort((a, b) => (a.row.date_et < b.row.date_et ? 1 : a.row.date_et > b.row.date_et ? -1 : a.row.session.localeCompare(b.row.session)));
}

export async function loadList(userId: string): Promise<MyNumber[]> { try { return parseList(await AsyncStorage.getItem(key(userId))); } catch { return []; } }
export async function saveList(userId: string, list: readonly MyNumber[]): Promise<void> { await AsyncStorage.setItem(key(userId), JSON.stringify(list.slice(0, MAX_NUMBERS))); }
