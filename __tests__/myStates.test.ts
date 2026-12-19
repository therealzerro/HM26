/** WEBAPP-UI-3 items 1 to 5 (Ledger 12/18): the one list of states, its limit, the old list moving in, a tracked number's place. */
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LADDER } from '@/constants/ladder';
import { STATES_COPY } from '@/constants/myStatesCopy';
import { onHomeStream, type Deps } from '@/lib/memberAuth';
import { addTracked, trackedPlace } from '@/lib/memberTracked';
import { getMyStates, joinFollowed, setMyStates, type MyStates } from '@/lib/myStates';
import { reachTop } from '@/lib/ladder';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ses = { access_token: 't', refresh_token: 'r', expires_at: 9e9, user_id: 'u1', email: 'a@example.com' };
/** A small server: the list and the plan's limit, as the migration keeps them. */
const server = (states: string[], pro: boolean, status = 200) => {
  const cap = pro ? LADDER.statesPro : LADDER.statesFree, calls: { fn: string; body: any }[] = [], db = { states };
  const mine = () => ({ states: db.states, used: db.states.slice(0, cap), cap, pro });
  const d = { url: 'https://x.test', anonKey: 'k', now: () => 0, storage: {}, fetch: async (url: string, i: any) => {
    const fn = url.split('/').pop()!, body = i.body ? JSON.parse(i.body) : {}; calls.push({ fn, body });
    if (status !== 200 && fn.startsWith('member_states')) return { ok: false, status, json: async () => ({}) };
    if (url.includes('/profiles')) return { ok: true, status: 200, json: async () => [{ home_stream: 'OH' }] };
    if (fn === 'member_states_set') { const p = body.p_states as string[]; if (p.length > cap && !p.every(x => db.states.includes(x))) return { ok: true, status: 200, json: async () => ({ ok: false, why: 'count' }) }; db.states = p; return { ok: true, status: 200, json: async () => ({ ok: true, ...mine() }) }; }
    return { ok: true, status: 200, json: async () => mine() };
  } } as unknown as Deps;
  return { calls, db, d };
};
beforeEach(() => AsyncStorage.clear());

describe('the limit, per plan', () => {
  it('Free 2, Pro 8; past it nothing is saved and no screen is told', async () => {
    expect([LADDER.statesFree, LADDER.statesPro]).toEqual([2, 8]);
    let heard = 0; const stop = onHomeStream(() => { heard++; });
    const f = server(['FL', 'OH'], false); expect(await setMyStates(ses, ['FL', 'OH', 'GA'], f.d)).toEqual({ ok: false, why: 'count' }); expect(f.db.states).toEqual(['FL', 'OH']); expect(heard).toBe(0);
    const p = server(['FL', 'OH'], true), r = await setMyStates(ses, ['FL', 'OH', 'GA'], p.d); expect(r).toMatchObject({ ok: true, mine: { used: ['FL', 'OH', 'GA'] } }); expect(heard).toBe(1); stop();
  });
  it('when Pro ends the rest stay stored and only the first two count; taking one away is always allowed', async () => {
    const s = server(['FL', 'OH', 'GA', 'TX'], false); expect(await getMyStates(ses, s.d)).toMatchObject({ states: ['FL', 'OH', 'GA', 'TX'], used: ['FL', 'OH'] });
    expect(await setMyStates(ses, ['OH', 'GA', 'TX'], s.d)).toMatchObject({ ok: true, mine: { used: ['OH', 'GA'] } });
    expect(STATES_COPY.kept).toBe('Free uses the first 2. The others are kept for you and come back with Pro.');
  });
  it('the offer: one line and a tap, nothing opens by itself', () => {
    const c = read('components/member/MyStates.tsx'); expect(c).toContain("onPress={() => reach('states')}"); expect(c.match(/reach\('states'\)/g)).toHaveLength(1);
    expect(reachTop('states', null).line).toBe('Free keeps 2 states. Pro keeps 8.');
  });
});

describe('"Followed states" on the device moves in once', () => {
  const at = 'hm:followed:u1', mine = (states: string[], cap: number): MyStates => ({ states, used: states, cap, pro: cap > 2 });
  it('joined up to the limit, the account\'s own first', () => {
    expect(joinFollowed(mine(['FL'], 2), ['OH', 'GA'])).toEqual(['FL', 'OH']); expect(joinFollowed(mine(['FL'], 8), ['OH', 'FL', 'GA'])).toEqual(['FL', 'OH', 'GA']);
    expect(joinFollowed(mine(['FL', 'OH'], 2), ['GA'])).toBeNull(); expect(joinFollowed(mine([], 2), ['GA'])).toBeNull();   // no state picked yet: the first choice stays the member's
  });
  it('several screens asking together make one move, and the old list is gone after it', async () => {
    await AsyncStorage.setItem(at, JSON.stringify(['OH', 'GA'])); const s = server(['FL'], false);
    for (const r of await Promise.all([getMyStates(ses, s.d), getMyStates(ses, s.d)])) expect(r.used).toEqual(['FL', 'OH']);
    expect(s.calls.filter(c => c.fn === 'member_states_set')).toHaveLength(1); expect(await AsyncStorage.getItem(at)).toBeNull();
  });
  it('a failed move keeps the old list for next time', async () => {
    await AsyncStorage.setItem(at, JSON.stringify(['OH'])); const s = server(['FL'], false), f = s.d.fetch;
    s.d.fetch = (async (u: string, i: any) => (u.endsWith('_set') ? { ok: false, status: 500, json: async () => ({}) } : (f as any)(u, i))) as never;
    expect((await getMyStates(ses, s.d)).used).toEqual(['FL']); expect(await AsyncStorage.getItem(at)).not.toBeNull();
  });
  it('before the list is set up, the one state stands', async () => { expect(await getMyStates(ses, server([], false, 404).d)).toEqual({ states: ['OH'], used: ['OH'], cap: 1, pro: false }); });
  it('no screen reads the device list any more', () => {
    for (const f of fs.readdirSync(path.join(__dirname, '../components/member')).filter(x => x.endsWith('.tsx'))) expect([f, /hm:followed|loadFollowed/i.test(read(`components/member/${f}`))]).toEqual([f, false]);
  });
});

describe('where a tracked number is looked for', () => {
  it('three choices, "My state(s)" first; each number shows its own', () => {
    expect(STATES_COPY.scope).toEqual({ mine: 'My state(s)', all: 'All states', pick: 'Pick states' });
    expect(read('components/member/Tracked.tsx')).toContain("useState<TrackMode>('mine')");
    expect([trackedPlace({ mode: 'mine', picked: [] }), trackedPlace({ mode: 'all', picked: [] }), trackedPlace({ mode: 'pick', picked: ['FL', 'OH'] })]).toEqual(['My state(s)', 'All states', 'Florida, Ohio']);
  });
  it('the choice is what is saved; picks go only with "Pick states"', async () => {
    const s = server(['FL'], true); await addTracked(ses, '123', 'mine', ['TX'], s.d); await addTracked(ses, '123', 'pick', ['TX'], s.d);
    expect(s.calls.map(c => c.body)).toEqual([{ p_digits: '123', p_mode: 'mine', p_states: [] }, { p_digits: '123', p_mode: 'pick', p_states: ['TX'] }]);
  });
  it('a number tracked before keeps its state, as "Pick states"', () => {
    const sql = read('supabase/migrations/2026_12_19_member_states.sql'); expect(sql).toMatch(/UPDATE public\.member_tracked[\s\S]{0,200}'pick'/);
  });
});

describe('Profile', () => {
  const a = read('components/member/MemberAccount.tsx');
  it('one row first, the states right under it; the plan is said once; the old blocks are gone', () => {
    const at = ['testID="profile-row"', 'testID="profile-more"', '<YourStates mine={mine}', 'L.secHistory', 'testID="appearance"'].map(x => a.indexOf(x)); expect(at).toEqual([...at].sort((x, y) => x - y)); expect(at[0]).toBeGreaterThan(0);
    expect(a).not.toMatch(/secFollow|planLine|mornings|LinearGradient/i);
  });
});
