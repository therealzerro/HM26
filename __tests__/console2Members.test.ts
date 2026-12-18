/** CONSOLE-2 part A. The database side is proved by scripts/sqlcheck/console2.sh (41, throwaway Postgres); this file holds the walls around it. */
import fs from 'fs';
import path from 'path';
import { FRESH_CODE_SECONDS, freshCodeAt } from '../supabase/functions/_shared/consoleGate';
import { sampleApi } from '../console/sample';
import { AccountClosed, sessionFromTokenHash, sessionFromUrl, type Deps } from '../lib/memberAuth';
import { getAccess, MemberDataError } from '../lib/memberData';
import { MEMBER_COPY } from '../constants/memberCopy';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const M = read('supabase/migrations/2026_12_17_console2_members.sql');
const fn = read('supabase/functions/console-pro/index.ts');
const body = (name: string) => { const at = M.indexOf(`FUNCTION public.${name}(`); expect(at).toBeGreaterThan(0); return M.slice(at, M.indexOf('$f$;', at)); };
const NOW = 1_800_000_000;

describe('a delete needs a code typed for it', () => {
  const at = (t: number) => ({ aal: 'aal2', amr: [{ method: 'totp', timestamp: t }] });
  it('two minutes, and not one second more', () => {
    expect(FRESH_CODE_SECONDS).toBe(120);
    expect(freshCodeAt(at(NOW - 120), NOW)).toBe(new Date((NOW - 120) * 1000).toISOString());
    expect(freshCodeAt(at(NOW - 121), NOW)).toBeNull();
    expect(freshCodeAt(null, NOW)).toBeNull();
    expect(freshCodeAt({ aal: 'aal1', amr: [{ method: 'otp', timestamp: NOW }] }, NOW)).toBeNull();
  });
  it('the server checks it before either delete, and the photo goes only after every database check', () => {
    const act = fn.slice(fn.indexOf('async function memberAct'), fn.indexOf('type ImportRow'));
    const fresh = act.indexOf('freshCodeAt(claims'); expect(fresh).toBeGreaterThan(0);
    expect(act.indexOf("rpc('console_unfinished_erase'")).toBeGreaterThan(fresh);
    const look = act.indexOf('p_dry: true'), photo = act.indexOf('/storage/v1/object/'), go = act.indexOf('p_dry: false');
    expect(look).toBeGreaterThan(fresh); expect(photo).toBeGreaterThan(look); expect(go).toBeGreaterThan(photo);
  });
});

describe('the migration', () => {
  it('every door checks the operator, and every one that changes something is logged', () => {
    for (const f of ['console_people', 'console_member_page', 'console_member_target', 'console_member_email_done', 'console_unfinished_erase']) expect(body(f)).toContain('PERFORM public.console_require_operator(p_operator);');
    for (const f of ['console_member_link', 'console_member_signout', 'console_member_block', 'console_member_pro_give', 'console_member_email_check', 'console_member_erase']) expect(body(f)).toContain('public.console_member_target(p_operator, p_q)');
    for (const f of ['console_member_link', 'console_member_signout', 'console_member_block', 'console_member_pro_give', 'console_member_email_done', 'console_member_erase', 'console_unfinished_erase']) expect(body(f)).toContain('INSERT INTO public.operator_log');
  });
  it('the log and the kept line never take an address; the hash alone does', () => {
    for (const l of M.split('\n').filter(x => x.includes('INSERT INTO public.operator_log'))) expect(l).not.toMatch(/email\b|v_old|v_new/);
    expect(M).toContain('INSERT INTO public.member_deletions (operator_id, email_hash, had_week, reason, code_at)');
  });
  it('the two free-week grants are the ladder file\'s, with the one added line', () => {
    const ladder = read('supabase/migrations/2026_12_17_cta2_ladder.sql');
    for (const f of ['member_trial_grant', 'member_first_play_grant']) {
      const at = ladder.indexOf(`FUNCTION public.${f}(`), was = ladder.slice(at, ladder.indexOf('$f$;', at));
      expect(body(f).split('\n').filter(l => !l.includes('member_week_used')).join('\n')).toBe(was);
    }
  });
  it('the old delete, which asked for no code, is dropped', () => { expect(M).toContain('DROP FUNCTION IF EXISTS public.console_member_delete(uuid, text, text, text);'); expect(fn).not.toContain("'console_member_delete'"); });
});

describe('the console', () => {
  const now = Date.parse('2026-12-17T15:00:00Z');
  it('delete: the code first, then the exact email; then the member is gone from the list', async () => {
    const api = sampleApi(now), first = (await api.people('', 'all', 0))!, m = first.rows[0];
    await expect(api.freshCode('12')).rejects.toThrow('Nothing was changed');
    await expect(api.memberErase(m.account, 'other@example.com', 'asked')).rejects.toThrow('not this member');
    await api.memberErase(m.account, m.email, 'asked');
    expect((await api.people('', 'all', 0))!.found).toBe(first.found - 1);
    const app = read('console/app.ts');
    for (const call of ['api.memberErase(id', 'api.unfinishedErase(old']) expect(app.lastIndexOf('await api.freshCode(', app.indexOf(call))).toBeGreaterThan(app.indexOf(call) - 220);
  });
  it('the filters add up', async () => {
    const api = sampleApi(now), n = async (f: Parameters<typeof api.people>[1]) => (await api.people('', f, 0))!.found;
    expect((await n('signed')) + (await n('never'))).toBe(await n('all'));   // MEMBERS-VIEW-1: Pro now holds the free week; the full split is held in membersView.test.ts
  });
  it('says the two things a delete must say', () => {
    const c = read('console/copy.ts');
    expect(c).toContain('This does not cancel a Facebook subscription. Do that in Facebook.'); expect(c).toContain('Deleting is final. There is no undo.');
  });
});

describe('the member app, when an account is closed or signed out', () => {
  const s = { access_token: 'a.b.c', refresh_token: 'r', expires_at: 4e9, user_id: 'u', email: null };
  const deps = (status: number, answer: unknown) => {
    const removed: string[] = [];
    const d: Deps = { url: 'http://x', anonKey: 'k', now: () => 0, storage: { getItem: async () => null, setItem: async () => {}, removeItem: async k => { removed.push(k); } },
      fetch: (async () => ({ ok: status < 400, status, json: async () => answer })) as unknown as typeof fetch };
    return { d, removed };
  };
  it('a blocked account is told so on the tap and in the old link form; a used link is not', async () => {
    await expect(sessionFromTokenHash('abcdefgh1234', deps(403, { error_code: 'user_banned' }).d)).rejects.toBeInstanceOf(AccountClosed);
    await expect(sessionFromTokenHash('abcdefgh1234', deps(403, { error_code: 'otp_expired' }).d)).rejects.toThrow(MEMBER_COPY.expired);
    expect(() => sessionFromUrl('http://x/auth-callback#error=access_denied&error_code=user_banned', 0)).toThrow(AccountClosed);
  });
  it('only the server\'s own two words end the session on this device', async () => {
    for (const [status, message, ends] of [[401, 'signed_out', 1], [403, 'account_closed', 1], [401, 'JWT expired', 0], [403, 'permission denied', 0], [500, 'signed', 0]] as const) {
      const { d, removed } = deps(status, { message });
      await expect(getAccess(s, d)).rejects.toBeInstanceOf(MemberDataError);
      expect([message, removed.length]).toEqual([message, ends]);
    }
  });
  it('Ledger\'s words', () => {
    expect(`${MEMBER_COPY.closed} ${MEMBER_COPY.closedHelp}`).toBe('This account is closed. Contact support.');
    expect([MEMBER_COPY.expiredTitle, MEMBER_COPY.expired, MEMBER_COPY.newLink]).toEqual(['This sign-in link has been used or has expired', 'Ask for a new one. It takes a few seconds.', 'Email me a new link']);
  });
});
