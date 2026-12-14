/**
 * MKT-108 M5 — "States you follow": the member's own short list of streams, kept
 * on their device under their account. It only narrows what the Results screen
 * lists; it changes nothing on the server and no board. Pure except load/save.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: string) => `hm:followed:${userId}`;
/** Whatever was stored, kept only where it names a real stream; no repeats. */
export function parseFollowed(raw: string | null, known: readonly string[]): string[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? '[]'); } catch { return []; }
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && known.includes(x)))];
}
export const toggleFollowed = (list: readonly string[], code: string): string[] => (list.includes(code) ? list.filter(x => x !== code) : [...list, code]);
/** Rows of the followed streams; with nothing followed, every row. */
export const onlyFollowed = <T extends { jurisdiction: string }>(rows: readonly T[], followed: readonly string[]): T[] => (followed.length === 0 ? [...rows] : rows.filter(r => followed.includes(r.jurisdiction)));

export async function loadFollowed(userId: string, known: readonly string[]): Promise<string[]> { try { return parseFollowed(await AsyncStorage.getItem(key(userId)), known); } catch { return []; } }
export async function saveFollowed(userId: string, list: readonly string[]): Promise<void> { await AsyncStorage.setItem(key(userId), JSON.stringify(list)); }
