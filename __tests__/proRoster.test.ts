/** LAUNCH-1 section 6: the Pro roster and the claim link. Every row here is made up. */
import fs from 'fs';
import path from 'path';
import { claimByLink, claimKeyFromUrl, type Deps, type MemberSession } from '@/lib/memberAuth';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sql = read('supabase/migrations/2026_12_16_launch1_roster.sql');
const cut = (t: string) => { const i = t.indexOf('FUNCTION public.member_access()'); return t.slice(i, t.indexOf('$$;', i)); };

test('member_access is the live function plus one line', () => {
  const before = cut(read('supabase/migrations/2026_12_16_ops13b_console_members_list_log.sql'));
  expect(cut(sql)).toBe(before.replace('  SELECT public.member_seen();\n', '  SELECT public.member_seen();\n  SELECT public.member_roster_pro();\n'));
});
test('the console functions check the operator first, and no number, name or email goes into a log', () => {
  for (const f of ['console_roster(', 'console_roster_upload(', 'console_claim_key(']) { const b = sql.slice(sql.indexOf(`FUNCTION public.${f}`)); expect(b.slice(b.indexOf('BEGIN'), b.indexOf('BEGIN') + 80)).toContain('console_require_operator(p_operator)'); }
  expect(sql).toContain("VALUES (p_operator, 'roster_uploaded', NULL, trim(p_reason))");
  expect(sql).not.toMatch(/TO (anon|authenticated)/);
  for (const f of ['console-pro', 'pro-claim']) for (const l of read(`supabase/functions/${f}/index.ts`).split('\n').filter(x => /console\.(log|warn|error)/.test(x))) expect(l).not.toMatch(/rows|name|email/);
});
test('the key rides only in its own shape', () => {
  const k = 'a1b2c3d4e5f6a1b2c3d4e5f6';
  expect(claimKeyFromUrl(`https://x.test/auth-callback?claim=${k}#access_token=t`)).toBe(k);
  for (const bad of ['', '?claim=short', `?claim=${k}x`, '?claim=<b>']) expect(claimKeyFromUrl(`https://x.test/auth-callback${bad}#a=b`)).toBeNull();
});
test('the claim says sent, old link or name, and throws the plain line for anything else', async () => {
  const s = { access_token: 't', refresh_token: 'r', expires_at: 9e9, user_id: 'u', email: null } as MemberSession;
  const d = (status: number) => ({ url: 'https://x.test', anonKey: 'a', now: () => 0, storage: {}, fetch: async () => ({ ok: status < 400, status }) }) as unknown as Deps;
  for (const [st, want] of [[200, 'sent'], [409, 'old_link'], [422, 'name']] as const) expect(await claimByLink(s, 'k', 'Made Up', d(st))).toBe(want);
  await expect(claimByLink(s, 'k', 'Made Up', d(500))).rejects.toThrow('We could not send that. Try again.');
});
