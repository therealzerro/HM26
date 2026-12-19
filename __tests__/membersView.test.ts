/** MEMBERS-VIEW-1 (Ledger 12/18): the numbers at the top of Members, and the lists they open. Sample rows only. */
import { readFileSync } from 'fs';
import { sampleApi } from '../console/sample';
import { COPY as C } from '../console/copy';
import { WHO } from '../console/types';
const read = (p: string) => readFileSync(p, 'utf8');
const SQL = read('supabase/migrations/2026_12_18_members_view.sql'), NOW_SQL = read('supabase/migrations/2026_12_18_counts_fb.sql'), app = read('console/app.ts');
const now = Date.parse('2026-12-18T17:00:00Z');

describe('MEMBERS-VIEW-1', () => {
  it('every number equals the length of the list it opens', async () => {
    const api = sampleApi(now), who = (await api.people('', 'all', 0))!.who!;
    for (const k of WHO) {
      let n = 0;
      for (let page = 0; page < 3; page++) { const p = (await api.people('', k, page))!; n += p.rows.length + p.roster_rows!.length; expect([k, p.found]).toEqual([k, who[k]]); }
      expect([k, n]).toEqual([k, who[k]]);
    }
  });
  it('the splits add up', async () => {
    const w = (await sampleApi(now).people('', 'all', 0))!.who!;
    expect(w.signed + w.never).toBe(w.all);
    expect(w.paying + w.left + w.trial + w.given + w.invite + w.other).toBe(w.pro);
    expect(w.roster_in + w.roster_out).toBe(w.roster);
  });
  it('a test account leaves every count but its own, and comes back', async () => {
    const api = sampleApi(now), was = (await api.people('', 'all', 0))!, id = was.rows[0].account;
    await expect(api.memberTest(id, true, '')).rejects.toThrow('A reason is required.');
    await api.memberTest(id, true, 'my own account');
    const w = (await api.people('', 'all', 0))!.who!;
    expect(w.all).toBe(was.who!.all - 1); expect(w.test).toBe(was.who!.test + 1);
    await api.memberTest(id, false, 'undo');
    expect((await api.people('', 'all', 0))!.who).toEqual(was.who);
  });
  it('the server knows the same keys as the console, and reads count and list from them', () => {
    expect([...NOW_SQL.match(/v_keys constant text\[\] := ARRAY\[([^\]]+)\]/)![1].matchAll(/'(\w+)'/g)].map(m => m[1])).toEqual([...WHO]);
    expect(NOW_SQL).toContain("count(*) FROM m WHERE k = ANY (m.keys)"); expect(NOW_SQL).toContain('p_filter = ANY (m.keys)'); expect(NOW_SQL).toContain('p_filter = ANY (r.keys)');
    for (const k of WHO) expect([k, !!C.people.who.of[k], !!C.people.who.list[k]]).toEqual([k, true, true]);
  });
  it('both functions check the operator, are closed to browsers, and the mark is logged without an address', () => {
    expect(SQL.match(/PERFORM public\.console_require_operator\(p_operator\);/g)).toHaveLength(2);
    expect(SQL).toMatch(/REVOKE ALL ON FUNCTION public\.console_people\(uuid, text, text, int\), public\.console_member_test\(uuid, text, boolean, text\) FROM PUBLIC, anon, authenticated;/);
    expect(SQL.split('\n').find(l => l.includes('INSERT INTO public.operator_log'))).not.toMatch(/email/);
  });
  it('paying Pro is one number on both screens, and Today opens Members on that filter', () => {
    expect(app).toContain("value: String(w.roster)"); expect(C.people.who.today.roster).toBe('paying Pro'); expect(app).toContain("nav.go('members', { filter: k })");
  });
  // COUNTS-FB-1 (Ledger 12/18 6:38 PM). The rule itself runs against a throwaway database: scripts/counts_fb/check.sh.
  it('COUNTS-FB-1: only roster people, and only a first sign-in after the last roster email', async () => {
    const api = sampleApi(now), w = (await api.people('', 'all', 0))!.who!, p = (await api.people('', 'roster_since', 0))!;
    expect(p.rows).toEqual([]);                                             // roster rows only
    expect(p.roster_rows!.every(r => r.came)).toBe(true);
    expect([w.roster_since, w.roster_in]).toEqual([2, 3]);                  // the third signed in before the email
    expect(NOW_SQL).toContain("CASE WHEN f.came AND f.first_in > v_r1 THEN 'roster_since' END");
    expect(NOW_SQL).toContain("s.trigger = 'press' AND s.mail_id = 'R1' AND s.status = 'sent'");
  });
  it('COUNTS-FB-1: Counts reads the answer Members reads, every number opens its list, and the goal bar is one piece of code', () => {
    const cards = app.slice(app.indexOf('function whoCards'), app.indexOf('async function countsTab'));
    expect(app).toMatch(/api\.invites\(\), api\.people\('', 'all', 0\)\]\)/);
    for (const k of ['pro', 'trial', 'paying', 'given', 'roster', 'roster_in', 'roster_out', 'roster_since']) expect(cards).toContain(`num('${k}'`);
    expect(cards).toContain("nav.go('members', { filter: k })");
    expect(cards).not.toMatch(/api\./);                                     // no second source
    expect(app.match(/goalBar\(w\)/g)).toHaveLength(2);
  });
});
