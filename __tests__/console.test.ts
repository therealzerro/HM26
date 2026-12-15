/** OPS-13 — operator console: the gate, the PRO tab's rules, and the walls between it and the member app. */
import fs from 'fs';
import path from 'path';
import { CONSOLE_SESSION_SECONDS, readClaims, secondFactorRefusal } from '../supabase/functions/_shared/consoleGate';
import { sampleApi } from '../console/sample';
import { Refused } from '../console/types';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
const NOW = 1_800_000_000;

describe('the gate: a second factor at most 12 hours old (Ledger 3:59 PM, answer 1)', () => {
  it('reads a token and refuses one that is not a token', () => {
    expect(readClaims(token({ aal: 'aal2', sub: 'é' }))).toEqual({ aal: 'aal2', sub: 'é' });
    expect(readClaims('nonsense')).toBeNull();
    expect(readClaims('a.%%%.c')).toBeNull();
  });
  it('email link alone is refused', () => {
    expect(secondFactorRefusal({ aal: 'aal1', amr: [{ method: 'otp', timestamp: NOW }] }, NOW)).toBe('no_second_factor');
    expect(secondFactorRefusal(null, NOW)).toBe('no_second_factor');
    expect(secondFactorRefusal({ aal: 'aal2', amr: [{ method: 'otp', timestamp: NOW }] }, NOW)).toBe('no_second_factor');
  });
  it('a code inside 12 hours passes; one second past is refused; a code from the future is refused', () => {
    expect(CONSOLE_SESSION_SECONDS).toBe(43200);
    const at = (t: number) => ({ aal: 'aal2', amr: [{ method: 'otp', timestamp: NOW - 90000 }, { method: 'totp', timestamp: t }] });
    expect(secondFactorRefusal(at(NOW - 43200), NOW)).toBeNull();
    expect(secondFactorRefusal(at(NOW - 43201), NOW)).toBe('second_factor_too_old');
    expect(secondFactorRefusal(at(NOW + 600), NOW)).toBe('second_factor_too_old');
  });
});

describe('console-pro function, as written', () => {
  const f = read('supabase/functions/console-pro/index.ts');
  it('asks the auth server, then checks the second factor, and only then touches the database', () => {
    const who = f.indexOf('/auth/v1/user'), gate = f.indexOf('secondFactorRefusal(readClaims'), db = f.indexOf('/rest/v1/rpc/');
    expect(who).toBeGreaterThan(0); expect(gate).toBeGreaterThan(who); expect(db).toBeGreaterThan(gate);
    expect(f).toContain("bearer === ANON_KEY");
    expect(f).toContain('p_operator: user.id');                       // the caller's id comes from the auth server, never from the body
    expect(f).not.toMatch(/body\.(operator|user|p_operator)/);
  });
  it('answers no open origin and logs no email', () => {
    expect(f).not.toContain("'Access-Control-Allow-Origin': '*'");
    for (const line of f.split('\n').filter(l => /console\.(log|warn|error)/.test(l))) expect(line).not.toMatch(/email|text\b/);
  });
  it('is not yet in the function config (not deployed)', () => { expect(read('supabase/config.toml')).not.toContain('console-pro'); });
});

describe('the draft migration', () => {
  const m = read('supabase/migrations/2026_12_15_ops13_console_pro.sql');
  it('every console function the browser door can reach checks the operator list first', () => {
    const bodies = m.split(/CREATE OR REPLACE FUNCTION public\./).slice(1).map(b => b.slice(0, b.indexOf('END $f$;')));
    const open = bodies.filter(b => !/^console_(require_operator|find_member)\(/.test(b));
    expect(open.map(b => b.slice(0, b.indexOf('('))).sort()).toEqual(['console_pro_decide', 'console_pro_end', 'console_pro_grant', 'console_pro_history', 'console_pro_overview', 'console_whoami']);
    for (const b of open) expect(b.slice(b.indexOf('BEGIN')).trimStart().split('\n')[1].trim()).toBe('PERFORM public.console_require_operator(p_operator);');
  });
  it('every write also writes the operator log, and no function is open to a browser role', () => {
    for (const name of ['console_pro_decide', 'console_pro_grant', 'console_pro_end']) {
      const b = m.slice(m.indexOf(`FUNCTION public.${name}(`)); expect(b.slice(0, b.indexOf('END $f$;'))).toContain('INSERT INTO public.operator_log');
    }
    expect(m).toContain('REVOKE ALL ON public.operator_log FROM PUBLIC, anon, authenticated;');
    expect(m).not.toMatch(/TO (anon|authenticated)/);
    expect(m).toMatch(/source <> 'operator_preview' AND NOT public\.is_internal_account/);
    expect(m.match(/operator_log \(operator_id, action, target, reason/g)!.length).toBe(3);
    expect(m).not.toMatch(/operator_log[^;]*email/);
  });
});

describe('the PRO tab rules, on sample data', () => {
  const now = Date.parse('2026-12-15T15:00:00Z');
  it('a reason is required on approve, reject, grant and end; each write leaves one log row', async () => {
    const api = sampleApi(now);
    const o = await api.overview();
    expect(o.claims.length).toBe(2); expect(o.by_source).toEqual({ facebook: 2, admin: 1, pass: 1 });
    await expect(api.decide(o.claims[0].id, true, ' ')).rejects.toBeInstanceOf(Refused);
    await expect(api.end(o.active[0].id, 'no')).rejects.toBeInstanceOf(Refused);
    await expect(api.grant(o.claims[1].account, 30, '')).rejects.toBeInstanceOf(Refused);
    await expect(api.grant(o.claims[1].account, 0, 'support')).rejects.toBeInstanceOf(Refused);
    await expect(api.grant('nobody@example.com', 30, 'support')).rejects.toBeInstanceOf(Refused);
    expect(api.log.length).toBe(0);
    await api.decide(o.claims[0].id, true, 'seen in the group');
    await api.decide(o.claims[1].id, false, 'not on the list');
    await api.grant(o.claims[1].account, 7, 'support');
    await api.end(o.active[0].id, 'asked to stop');
    expect(api.log.map(l => l.action)).toEqual(['claim_approved', 'claim_rejected', 'pro_granted', 'pro_ended']);
    const after = await api.overview();
    expect(after.claims.length).toBe(0); expect(after.active.length).toBe(5);
    const hist = await api.history(o.active[0].account);
    expect(hist.found && hist.rows[0].status).toBe('revoked');
  });
  it('approve comes pre-filled with the ruled reason; reject, grant and end do not (Ledger 6:33 PM)', () => {
    const app = read('console/app.ts');
    expect(read('console/copy.ts')).toContain("approveReason: 'Facebook subscription confirmed'");
    expect(app.match(/P\.approveReason/g)!.length).toBe(1);
    expect(app).toMatch(/api\.decide\(c\.id, true, r\), P\.approveReason\)/);
    expect(app).toMatch(/api\.decide\(c\.id, false, r\)\)/);
    expect(app).toContain("if (r.i.value.trim().length < 3) { said.textContent = P.needReason; return; }");
  });
  it('a roll-back check file stands beside the draft migration and ends by raising', () => {
    const c = read('supabase/tests/ops13_console_pro_check.sql');
    expect(c.trim().endsWith("RAISE EXCEPTION 'RESULT%', out;\nEND $$;")).toBe(true);
    expect(c).not.toMatch(/\bCOMMIT\b|u\.email|\.email\b/i);
    for (const f of ['console_whoami', 'console_pro_overview', 'console_pro_history', 'console_pro_decide', 'console_pro_grant', 'console_pro_end', 'console_find_member']) expect(c).toContain(`public.${f}(`);
  });
  it('sample accounts are invented: example.com only', () => { expect(read('console/sample.ts').match(/@[a-z0-9.-]+\.[a-z]+/g)).toEqual(['@example.com']); });
});

describe('walls', () => {
  const files = fs.readdirSync(path.join(root, 'console')).filter(f => f.endsWith('.ts'));
  it('the console imports nothing from the app, and never writes markup from data', () => {
    for (const f of files) {
      const c = read('console/' + f);
      for (const m of c.matchAll(/from '([^']+)'/g)) expect(`${f}: ${/^(\.\/|esbuild$|fs$|path$)/.test(m[1])}`).toBe(`${f}: true`);
      expect(`${f}: ${/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(c)}`).toBe(`${f}: false`);
      expect(`${f}: ${/localStorage/.test(c)}`).toBe(`${f}: false`);
    }
  });
  it('the member build stops on any console file, and nothing in the app, site or join page names the console', () => {
    expect(read('metro.config.js')).toMatch(/OPERATOR_DIRS = \[[^\]]*'console'/);
    for (const dir of ['app', 'components', 'lib', 'site', 'join', 'constants']) {
      const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'dist' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(d, e.name)] : []);
      for (const f of walk(path.join(root, dir))) expect(`${path.relative(root, f)}: ${/from '[^']*\/console\/|console-pro/.test(fs.readFileSync(f, 'utf8'))}`).toBe(`${path.relative(root, f)}: false`);
    }
  });
  it('the built page is closed to search and to framing, and the sample build names no server', () => {
    const b = read('console/build.ts');
    expect(b).toContain('noindex,nofollow,noarchive'); expect(b).toContain("frame-ancestors 'none'"); expect(b).toContain("script-src 'self'");
    expect(b).toContain(`const connect = sample ? "'none'"`);
  });
});
