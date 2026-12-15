/**
 * MKT-108 M5 restore step 6 — the member Number Book's named lists, in the app's shape
 * (app/(tabs)/book.tsx: id, name, scope, states, numbers with a note and a star).
 * Kept on the member's device under their own key, like My numbers (lib/myNumbers.ts).
 * No server table and no server call: nothing here leaves the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ResultRow, Scope } from '@/lib/memberData';

export interface BookNumber { combo: string; note: string; starred: boolean; score?: number }
export interface BookList { id: string; name: string; scope: Scope; states: string[]; combos: BookNumber[] }
export const MAX_LISTS = 30;
export const MAX_PER_LIST = 200;
export const MAX_NAME = 40;
const MAX_NOTE = 60;
const DIGITS = /^[0-9]{3}$/;
const SCOPES: readonly string[] = ['allday', 'midday', 'evening'];
const key = (userId: string) => `hm:number-book:${userId}`;

/** Whatever was stored, made safe: well-formed lists and numbers only, no duplicates, capped. */
export function parseLists(raw: string | null, known: readonly string[]): BookList[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? '[]'); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const ids = new Set<string>(); const out: BookList[] = [];
  for (const l of v as any[]) {
    if (!l || typeof l.id !== 'string' || !l.id || ids.has(l.id) || typeof l.name !== 'string' || !l.name.trim()) continue;
    ids.add(l.id);
    const seen = new Set<string>(); const combos: BookNumber[] = [];
    for (const c of Array.isArray(l.combos) ? l.combos : []) {
      if (!c || typeof c.combo !== 'string' || !DIGITS.test(c.combo) || seen.has(c.combo) || combos.length >= MAX_PER_LIST) continue;
      seen.add(c.combo);
      combos.push({ combo: c.combo, note: typeof c.note === 'string' ? c.note.slice(0, MAX_NOTE) : '', starred: c.starred === true, ...(typeof c.score === 'number' && isFinite(c.score) ? { score: c.score } : {}) });
    }
    out.push({ id: l.id, name: l.name.trim().slice(0, MAX_NAME), scope: SCOPES.includes(l.scope) ? l.scope : 'allday', states: (Array.isArray(l.states) ? l.states : []).filter((x: unknown): x is string => typeof x === 'string' && known.includes(x)), combos });
    if (out.length >= MAX_LISTS) break;
  }
  return out;
}

export interface Activity { count: number; last: ResultRow | null }
/**
 * Draws of each number's three digits (any order) among `results`, newest first:
 * how many, and the latest. A count of what was drawn, nothing more.
 */
export function activityOf(combos: readonly string[], results: readonly ResultRow[]): Map<string, Activity> {
  const setOf = (d: string) => d.split('').sort().join('');
  const bySet = new Map<string, Activity>();
  for (const c of combos) if (DIGITS.test(c)) bySet.set(setOf(c), { count: 0, last: null });
  for (const r of results) {
    const a = bySet.get(setOf(r.result_digits)); if (!a) continue;
    a.count += 1;
    if (!a.last || r.date_et > a.last.date_et || (r.date_et === a.last.date_et && r.session === 'evening' && a.last.session === 'midday')) a.last = r;
  }
  const out = new Map<string, Activity>();
  for (const c of combos) { const a = bySet.get(setOf(c)); if (a) out.set(c, a); }
  return out;
}

export async function loadLists(userId: string, known: readonly string[]): Promise<BookList[]> { try { return parseLists(await AsyncStorage.getItem(key(userId)), known); } catch { return []; } }
export async function saveLists(userId: string, lists: readonly BookList[]): Promise<void> { await AsyncStorage.setItem(key(userId), JSON.stringify(lists.slice(0, MAX_LISTS))); }
