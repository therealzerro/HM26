/** P4 (Ledger 2026-12-15 4:26 PM): taps are counted by name and day, and nothing about the member goes with them. */
import fs from 'fs';
import path from 'path';
import { PRO_EVENTS, PRO_ORIGINS, countEvent, resetCounting } from '@/lib/memberCount';
import { sampleApi } from '../console/sample';
import { COPY as CONSOLE_COPY } from '../console/copy';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sql = read('supabase/migrations/2026_12_16_p4_member_events.sql');
const now = read('supabase/migrations/2026_12_19_member_states.sql');   // the newest list of names
const deps = (status: number, signedIn = true) => {
  const calls: { url: string; init: any }[] = [];
  const ses = JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: 9e9, user_id: 'user-1', email: 'a@example.com' });
  return { calls, d: { url: 'https://x.test', anonKey: 'anon', now: () => 1e12, storage: { getItem: async () => (signedIn ? ses : null), setItem: async () => {}, removeItem: async () => {} },
    fetch: (async (url: string, init: any) => { calls.push({ url, init }); if (status === 0) throw new Error('offline'); return { ok: status < 300, status }; }) as any } };
};
beforeEach(resetCounting);

it('sends the name and nothing else', async () => {
  const { calls, d } = deps(204);
  await countEvent('block_open.pill', d);
  expect(calls).toHaveLength(1); expect(calls[0].url).toBe('https://x.test/rest/v1/rpc/member_count');
  expect(JSON.parse(calls[0].init.body)).toEqual({ p_name: 'block_open.pill' });
});
it('signed out: no call. Offline or refused: no error reaches the screen. Not applied yet: one call, then silence', async () => {
  const out = deps(204, false); await countEvent('number_saved', out.d); expect(out.calls).toHaveLength(0);
  for (const st of [0, 500]) await expect(countEvent('number_saved', deps(st).d)).resolves.toBeUndefined();
  const no = deps(404); await countEvent('number_saved', no.d); await countEvent('state_picked', no.d); expect(no.calls).toHaveLength(1);
});
it('the database list is exactly the app list, and the table holds a day, a name and a number', () => {
  const rx = new RegExp(/name ~ '([^']+)'/.exec(now)![1]);
  for (const e of PRO_EVENTS) for (const o of PRO_ORIGINS) expect(rx.test(`${e}.${o}`)).toBe(true);
  for (const n of ['number_saved', 'state_picked']) expect(rx.test(n)).toBe(true);
  for (const n of ['block_open', 'block_open.x', 'block_open.pill.user-1', 'number_saved.pill', '']) expect(rx.test(n)).toBe(false);
  expect(/origin\|/.test(rx.source)).toBe(false);
  expect(new RegExp(`\\(${PRO_EVENTS.join('\\|')}\\)`).test(sql.replace(/\\/g, ''))).toBe(true); expect(now).toContain(`(${PRO_ORIGINS.join('|')})`);
  const table = /CREATE TABLE IF NOT EXISTS public\.member_event_days \(([\s\S]*?)\n\);/.exec(sql)![1];
  expect(table.match(/^ {2}(\w+)\s+(date|text|int)/gm)!.map(l => l.trim().split(/\s+/)[0])).toEqual(['day_et', 'name', 'n']);
  expect(table).not.toMatch(/user|uuid|email|(?<![a-z])ip(?![a-z])|device/i);
});
it('grants: signed-in members may add one; nobody reads the table or the funnel from a browser; the operator list comes first', () => {
  expect(sql.match(/^GRANT .*$/gm)).toEqual(['GRANT EXECUTE ON FUNCTION public.member_count(text) TO authenticated;', 'GRANT EXECUTE ON FUNCTION public.console_funnel(uuid, int) TO service_role;']);
  expect(sql).toMatch(/console_funnel[\s\S]*?BEGIN\n  PERFORM public\.console_require_operator\(p_operator\);/);
  expect(sql).toContain('is_internal_account(auth.uid()) THEN RETURN');
});
it('each tap is counted where it succeeds: a claim after the server took it, a number after it was saved', () => {
  expect(read('components/member/ProCovered.tsx')).toMatch(/await claimFacebook\(ses\); proEvent\('claim', origin\)/);
  for (const f of ['MemberCheck', 'MemberNumber', 'MemberSlates', 'MemberNumbers']) expect(`${f} ${read(`components/member/${f}.tsx`).includes("countEvent('number_saved')")}`).toBe(`${f} true`);
  for (const f of ['MyAccount', 'MemberAccount']) expect(read(`components/member/${f}.tsx`)).toMatch(/await setHomeStream\([^;]*\); void countEvent\('state_picked'\)/);
  expect(read('components/member/MemberResultsTab.tsx')).toMatch(/if \(!r\.ok\) \{[^\n]*return; \} void countEvent\('state_picked'\)/);
});
it('the console funnel adds up, names every origin, and says taps are not people', async () => {
  const f = (await sampleApi(Date.parse('2026-12-15T15:00:00Z')).funnel(30))!;
  expect(f.by_origin.reduce((n, o) => n + o.opens, 0)).toBe(f.block_opens);
  expect(Object.keys(CONSOLE_COPY.members.origin).sort()).toEqual([...PRO_ORIGINS].sort());
  expect(CONSOLE_COPY.members.funnelNote).toContain('The last three are taps');
});
