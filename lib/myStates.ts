/**
 * WEBAPP-UI-3 item 4 (Ledger 12/18): "Your state(s)". ONE list, kept on the account (supabase/migrations/2026_12_19_member_states.sql).
 * Results opens on it; Home, My Numbers' "My state(s)" and the Track Record's "Your state(s)" read it from here and nowhere else.
 * The SERVER holds the limit: Free 2, Pro 8 (member_ladder; constants/ladder.ts is the mirror). When Pro ends the extra states stay
 * stored and only the first ones are used. The old list on the device ("Followed states") moves in once, up to the plan's limit.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LADDER } from '@/constants/ladder';
import { STREAMS } from '@/site/streams';
import { defaultDeps, getHomeStream, setHomeStream, tellHome, type Deps, type MemberSession } from './memberAuth';
import { MemberDataError, memberRpc } from './memberData';

const CODES: readonly string[] = STREAMS.map(s => s.code);
const key = (userId: string) => `hm:followed:${userId}`;

/** `states` = everything stored, first choice first. `used` = the ones that count on this plan. */
export interface MyStates { states: string[]; used: string[]; cap: number; pro: boolean }
export type SetAnswer = { ok: true; mine: MyStates } | { ok: false; why: 'count' };

/** Whatever was stored, kept only where it names a real stream; no repeats. */
export function parseStates(raw: unknown, known: readonly string[] = CODES): string[] {
  let v = raw;
  if (typeof raw === 'string' || raw == null) { try { v = JSON.parse((raw as string | null) ?? '[]'); } catch { return []; } }
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && known.includes(x)))] : [];
}
const read = (r: Partial<MyStates> | null): MyStates => ({ states: parseStates(r?.states ?? []), used: parseStates(r?.used ?? []), cap: Number(r?.cap) || LADDER.statesFree, pro: r?.pro === true });
/** Rows of these states; with none chosen, every row. */
export const onlyStates = <T extends { jurisdiction: string }>(rows: readonly T[], states: readonly string[]): T[] => (states.length === 0 ? [...rows] : rows.filter(r => states.includes(r.jurisdiction)));
/** The device's old list joined to the account's, up to the limit. Null = nothing to add. Pure. */
export function joinFollowed(mine: MyStates, followed: readonly string[]): string[] | null {
  if (!mine.states.length || mine.states.length >= mine.cap) return null;
  const next = [...new Set([...mine.states, ...followed])].slice(0, mine.cap);
  return next.length > mine.states.length ? next : null;
}

const missing = (e: unknown) => e instanceof MemberDataError && e.status === 404;   // the phone app, or the list not set up yet
const single = (home: string | null): MyStates => ({ states: home ? [home] : [], used: home ? [home] : [], cap: 1, pro: false });

const moving = new Map<string, Promise<MyStates>>();
export async function getMyStates(s: MemberSession, d: Deps = defaultDeps()): Promise<MyStates> {
  let mine: MyStates;
  try { mine = read(await memberRpc<MyStates | null>(s, 'member_states', {}, d)); }
  catch (e) { if (missing(e)) return single(await getHomeStream(s, d)); throw e; }
  const old = await AsyncStorage.getItem(key(s.user_id)).catch(() => null);
  if (!old || !mine.states.length) return mine;
  // Once: several screens may ask together, and one move serves them all.
  const going = moving.get(s.user_id) ?? (async () => {
    const next = joinFollowed(mine, parseStates(old));
    const r = next ? await memberRpc<MyStates & { ok: boolean }>(s, 'member_states_set', { p_states: next }, d) : null;
    await AsyncStorage.removeItem(key(s.user_id));
    return r ? read(r) : mine;
  })().catch(() => mine).finally(() => { moving.delete(s.user_id); });
  moving.set(s.user_id, going);
  return going;
}
/** The states every screen uses, first choice first. */
export const getUsedStates = async (s: MemberSession, d: Deps = defaultDeps()): Promise<string[]> => (await getMyStates(s, d)).used;

/** Save the list, then tell every open screen. Past the limit is an answer, and nothing is changed. */
export async function setMyStates(s: MemberSession, states: readonly string[], d: Deps = defaultDeps()): Promise<SetAnswer> {
  let r: MyStates & { ok: boolean };
  try { r = await memberRpc<MyStates & { ok: boolean }>(s, 'member_states_set', { p_states: states }, d); }
  catch (e) {
    if (!missing(e) || !states[0]) throw e;
    const one = states[states.length - 1]; await setHomeStream(s, one, CODES, d);   // one state there: the newest choice is it
    return { ok: true, mine: single(one) };
  }
  if (!r.ok) return { ok: false, why: 'count' };
  tellHome();
  return { ok: true, mine: read(r) };
}
