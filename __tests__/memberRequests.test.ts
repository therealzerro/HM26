/** OPS-15 E: member requests. SQL: supabase/tests/member_requests_local_check.sql (24, throwaway Postgres). */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const MIG = read('supabase/migrations/2026_12_17_ops15e_member_requests.sql');
const header = MIG.slice(0, MIG.indexOf('CREATE TABLE'));
const fn = read('supabase/functions/console-pro/index.ts');

describe('E1: "personal rows" names every table that holds an account', () => {
  it('each table with a user_id column, in any migration, is in the list at the top of the E migration', () => {
    const tables = new Set<string>();
    for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).filter(x => x.endsWith('.sql'))) {
      const sql = read(`supabase/migrations/${f}`);
      for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\(([\s\S]*?)\n\);/gi))
        if (/^\s*user_id\s/m.test(m[2])) tables.add(m[1]);
    }
    expect(tables.size).toBeGreaterThan(5);
    for (const t of tables) expect(`${t}: ${header.includes(t)}`).toBe(`${t}: true`);
  });
  it('the tables without a cascade are removed by hand; the list address too', () => {
    for (const t of ['member_plays', 'member_play_prefs', 'web_leads']) expect(MIG).toMatch(new RegExp(`DELETE FROM public\\.${t} WHERE`));
  });
  it('counts kept with no email, id or name; the log holds the 8-character tag only', () => {
    const tally = MIG.slice(MIG.indexOf('CREATE TABLE IF NOT EXISTS public.member_deletions'), MIG.indexOf(');', MIG.indexOf('member_deletions')));
    expect(tally).not.toMatch(/email|user_id|name/);
    for (const l of MIG.split('\n').filter(x => x.includes('INSERT INTO public.operator_log'))) expect(l).not.toMatch(/v_email|email/);
  });
  it('a typed account id, a reason; operator and test accounts refused', () => {
    for (const m of ['Type the account id % to confirm. Nothing was deleted.', 'A reason is required.', 'That is an operator or test account.']) expect(MIG).toContain(m);
  });
});

describe('E2/E3 and the console', () => {
  it('E2 uses the same two functions the unsubscribe link uses', () => {
    expect(MIG).toContain('SELECT public.web_lead_unsubscribe($1)');
    expect(MIG).toContain('SELECT public.web_lead_delete($1)');
  });
  it('console-pro maps each request to its database call, operator first; closed to members', () => {
    for (const [a, f] of [['member_page', 'console_member_page'], ['member_delete', 'console_member_delete'], ['list_find', 'console_list_find'], ['list_remove', 'console_list_remove']])
      expect(fn).toMatch(new RegExp(`${a}: b => .*'${f}'`));
    expect(MIG).toMatch(/REVOKE ALL ON FUNCTION[\s\S]*FROM PUBLIC, anon, authenticated;/);
    for (const f of ['console_member_page', 'console_member_delete', 'console_list_find', 'console_list_remove'])
      expect(MIG.slice(MIG.indexOf(`FUNCTION public.${f}(`))).toMatch(/^[\s\S]*?PERFORM public\.console_require_operator\(p_operator\)/);
  });
});
