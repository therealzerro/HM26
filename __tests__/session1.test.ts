/** SESSION-1 (Ledger 12/17 3:45 PM): sign-ins last; the code stays the guard. The browser half is scripts/session-check.ts. */
import fs from 'fs';
import path from 'path';
import { getSession, saveSession, signOut, type Deps } from '../lib/memberAuth';
import { DEVICE_SECONDS, emailTooOld } from '../supabase/functions/_shared/consoleGate';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const NOW = 1_800_000_000_000;
function deps(answer: (n: number) => { status?: number; body?: unknown }) {
  const calls: string[] = [], mem = new Map<string, string>();
  const d: Deps = { url: 'https://example.test', anonKey: 'anon', now: () => NOW,
    storage: { getItem: async k => mem.get(k) ?? null, setItem: async (k, v) => { mem.set(k, v); }, removeItem: async k => { mem.delete(k); } },
    fetch: (async (u: any) => { calls.push(String(u)); const r = answer(calls.length); await new Promise(x => setTimeout(x, 5)); return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body } as any; }) as any };
  return { d, calls, mem };
}
const s = (key: string, left: number) => ({ access_token: 'a', refresh_token: key, expires_at: NOW / 1000 + left, user_id: 'u-1', email: 'x@example.test' });
const good = { body: { access_token: 'a2', refresh_token: 'r2', expires_in: 3600 } };

describe('the member session', () => {
  it('ten calls at the same moment renew once', async () => {
    const x = deps(() => good); await saveSession(s('r', -99999), x.d);
    const all = await Promise.all(Array.from({ length: 10 }, () => getSession(x.d)));
    expect(all.every(v => v?.access_token === 'a2')).toBe(true); expect(x.calls).toHaveLength(1);
  });
  it('only the service saying the session is over ends it', async () => {
    for (const word of ['refresh_token_not_found', 'refresh_token_already_used', 'session_expired', 'user_banned']) {
      const x = deps(() => ({ status: 400, body: { error_code: word } })); await saveSession(s('r', -10), x.d); expect(await getSession(x.d)).toBeNull(); expect(x.mem.size).toBe(0); }
    for (const word of ['bad_json', 'captcha_failed', 'unexpected_failure']) {
      const x = deps(() => ({ status: 400, body: { error_code: word } })); await saveSession(s('r', -10), x.d); expect(await getSession(x.d)).toBeNull(); expect(x.mem.size).toBe(1); }
  });
  it('a sign-in stored while the old one was refused is kept', async () => {
    const x = deps(() => { void saveSession(s('newer', 3600), x.d); return { status: 400, body: { error_code: 'refresh_token_not_found' } }; });
    await saveSession(s('r', -10), x.d); expect((await getSession(x.d))?.refresh_token).toBe('newer'); expect(x.mem.size).toBe(1);
  });
  it('Sign Out is for this browser; other devices keep their sign-in', async () => {
    const x = deps(() => ({ status: 204 })); await saveSession(s('r', 3600), x.d); await signOut(x.d);
    expect(x.calls).toEqual(['https://example.test/auth/v1/logout?scope=local']); expect(x.mem.size).toBe(0);
  });
});

describe('the console', () => {
  const fn = read('supabase/functions/console-pro/index.ts'), live = read('console/live.ts');
  it('the email link is good for 24 hours per device, on the server too', () => {
    const t = NOW / 1000, at = (ago: number) => ({ aal: 'aal2', amr: [{ method: 'totp', timestamp: t }, { method: 'otp', timestamp: t - ago }] });
    expect(DEVICE_SECONDS).toBe(86_400); expect(emailTooOld(at(DEVICE_SECONDS), t)).toBe(false); expect(emailTooOld(at(DEVICE_SECONDS + 1), t)).toBe(true); expect(emailTooOld(null, t)).toBe(false);
    expect(live).toContain('DEVICE_HOURS = 24'); expect(live).not.toContain('sessionStorage');
    expect(fn.indexOf('if (emailTooOld(claims')).toBeGreaterThan(fn.indexOf('if (refusal) return json(401'));
  });
  it('a switch, an import write and a correction are refused without a fresh code, before their handlers', () => {
    const gate = fn.indexOf("body?.action === 'switch_set') && !freshCodeAt(claims");
    expect(gate).toBeGreaterThan(fn.indexOf('const refusal = secondFactorRefusal('));
    expect(fn.slice(gate - 110, gate)).toContain("(body?.action === 'import_write' || body?.action === 'result_correct' ||");
    for (const call of ['return await writeResults(user.id', 'return await switches(user.id']) expect(fn.indexOf(call)).toBeGreaterThan(gate);
    const app = read('console/app.ts'); expect(app.lastIndexOf('await api.freshCode(code.i.value)', app.indexOf('await api.importWrite('))).toBeGreaterThan(0);
  });
});
