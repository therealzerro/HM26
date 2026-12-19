/** OPS-13 — operator console: the gate, the PRO tab's rules, and the walls between it and the member app. */
import fs from 'fs';
import path from 'path';
import { CONSOLE_SESSION_SECONDS, readClaims, secondFactorRefusal } from '../supabase/functions/_shared/consoleGate';
import { sampleApi } from '../console/sample';
import { Refused } from '../console/types';
import { PASS_CATALOG } from '../supabase/functions/_shared/passCatalog';
import { ADJUST, PAYMENTS_LIVE, nextState, testProvider, type OrderState } from '../supabase/functions/_shared/payments';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
const NOW = 1_800_000_000;

describe('the gate: a second factor at most 24 hours old (the operator, Ledger 12/17 3:48 PM)', () => {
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
  it('a code inside 24 hours passes; one second past is refused; a code from the future is refused', () => {
    expect(CONSOLE_SESSION_SECONDS).toBe(86400);
    const at = (t: number) => ({ aal: 'aal2', amr: [{ method: 'otp', timestamp: NOW - 90000 }, { method: 'totp', timestamp: t }] });
    expect(secondFactorRefusal(at(NOW - 86400), NOW)).toBeNull();
    expect(secondFactorRefusal(at(NOW - 86401), NOW)).toBe('second_factor_too_old');
    expect(secondFactorRefusal(at(NOW + 600), NOW)).toBe('second_factor_too_old');
  });
});

describe('console-pro function, as written', () => {
  const f = read('supabase/functions/console-pro/index.ts');
  it('asks the auth server, then checks the second factor, and only then touches the database', () => {
    const who = f.indexOf('/auth/v1/user'), gate = f.indexOf('const claims = readClaims(bearer)'), db = f.indexOf('/rest/v1/rpc/', f.indexOf('Deno.serve('));   // helpers above the handler only run from inside it, after the gate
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
    expect(api.writes.length).toBe(0);
    await api.decide(o.claims[0].id, true, 'seen in the group');
    await api.decide(o.claims[1].id, false, 'not on the list');
    await api.grant(o.claims[1].account, 7, 'support');
    await api.end(o.active[0].id, 'asked to stop');
    expect(api.writes.map(l => l.action)).toEqual(['claim_approved', 'claim_rejected', 'pro_granted', 'pro_ended']);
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
  it('sample accounts are invented: example.com, and one mistyped address that is nobody', () => { const s = read('console/sample.ts'); expect([...new Set(s.match(/@[a-z0-9.-]+\.[a-z]+/g))].sort()).toEqual(['@example.com', '@gmial.com']); expect(s.match(/[\w.]+@gmial\.com/g)).toEqual(['sample.typo@gmial.com']); });
});

describe('MEMBERS, LIST and LOG (Ledger 2026-12-15 8:57 PM, Q5)', () => {
  const m = read('supabase/migrations/2026_12_16_ops13b_console_members_list_log.sql');
  const now = Date.parse('2026-12-15T15:00:00Z');
  const body = (sql: string, name: string) => { const b = sql.slice(sql.indexOf(`FUNCTION public.${name}(`)); return b.slice(0, b.indexOf('END $f$;')); };
  it('member_access is the applied function plus one line and VOLATILE, nothing else', () => {
    const cut = (t: string) => { const i = t.indexOf('CREATE OR REPLACE FUNCTION public.member_access()'); return t.slice(i, t.indexOf('$$;', i)); };
    const before = cut(read('supabase/migrations/2026_12_14_mkt108_m5f_results_open_boards_today.sql')), after = cut(m);
    expect(after.replace('LANGUAGE sql VOLATILE', 'LANGUAGE sql STABLE').replace('  SELECT public.member_seen();\n', '')).toBe(before);
    expect(body(m, 'member_seen')).toContain('EXCEPTION WHEN OTHERS THEN NULL;');
  });
  it('each function asks the operator list first, none is open to a browser role, and the list tab carries no address', () => {
    for (const n of ['console_members', 'console_list', 'console_log']) expect(body(m, n)).toMatch(/BEGIN\n  PERFORM public\.console_require_operator\(p_operator\);/);
    expect(m).not.toMatch(/TO (anon|authenticated)/);
    const l = body(m, 'console_list'); expect(l.slice(l.indexOf('SELECT jsonb_build_object('))).not.toMatch(/email/);
    expect(m.match(/is_internal_account/g)!.length).toBeGreaterThanOrEqual(3);
  });
  it('sample data: search, pages of 50, and a log row for every write', async () => {
    const api = sampleApi(now);
    const a = await api.members('', 0), b = await api.members('', 1);
    expect([a.rows.length, b.rows.length, a.total]).toEqual([50, 14, 64]);
    expect(a.pro + a.free).toBe(a.total);
    expect((await api.members(a.rows[3].account, 0)).rows).toEqual([a.rows[3]]);
    expect((await api.members('nobody', 0)).found).toBe(0);
    const l = await api.list(); expect(l.on_list + l.unsubscribed).toBe(l.total);
    const first = await api.log(null); expect(first.length).toBe(50);
    expect((await api.log(first[49].id)).length).toBe(3);
    await api.grant(a.rows[1].account, 7, 'support');
    expect((await api.log(null))[0]).toMatchObject({ action: 'pro_granted', account: a.rows[1].account, reason: 'support' });
  });
});

describe('PAYMENTS: built ready and OFF', () => {
  const enc = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
  const good = { delivery: 'd1', ref: 'test_1', kind: 'paid', cents: 500, currency: 'USD' };
  const order = (state: OrderState) => ({ state, cents: 500, currency: 'USD' });
  it('off, and the catalog is empty; the receiver answers before it reads anything', () => {
    expect(PAYMENTS_LIVE).toBe(false); expect(PASS_CATALOG).toEqual([]);
    const f = read('supabase/functions/order-confirm/index.ts');
    expect(f.indexOf("if (!PAYMENTS_LIVE) return answer(404")).toBeGreaterThan(0);
    expect(f.indexOf("if (!PAYMENTS_LIVE) return answer(404")).toBeLessThan(f.indexOf('req.arrayBuffer'));
    expect(f.indexOf('verifyConfirmation(raw')).toBeLessThan(f.indexOf('/rest/v1/rpc/order_confirm'));
    expect(read('supabase/config.toml')).not.toContain('order-confirm');
  });
  it('a signature is good only for the exact bytes, the same secret, and never with an empty secret', async () => {
    const p = testProvider('made-for-this-test'), raw = enc(good), sig = await p.sign(raw);
    expect(await p.verifyConfirmation(raw, sig)).toBe(true);
    expect(await p.verifyConfirmation(enc({ ...good, cents: 501 }), sig)).toBe(false);
    expect(await testProvider('another').verifyConfirmation(raw, sig)).toBe(false);
    expect(await testProvider('').verifyConfirmation(raw, sig)).toBe(false);
    for (const bad of [null, '', 'zz', sig.slice(2)]) expect(await p.verifyConfirmation(raw, bad)).toBe(false);
    expect(p.parseConfirmation(raw)).toEqual(good);
    for (const bad of [{ ...good, kind: 'gift' }, { ...good, cents: -1 }, { ...good, cents: 1.5 }, { ...good, ref: "x' or 1=1" }, null]) expect(p.parseConfirmation(enc(bad))).toBeNull();
  });
  it('only a whole payment in the right currency on an open order is paid', () => {
    const paid = (cents: number, currency = 'USD') => ({ kind: 'paid' as const, cents, currency });
    expect(nextState(order('created'), paid(500))).toBe('paid');
    expect(nextState(order('pending'), paid(499))).toBe('underpaid');
    expect(nextState(order('pending'), paid(500, 'CAD'))).toBe('underpaid');
    expect(nextState(order('underpaid'), paid(500))).toBe('paid');
    for (const s of ['expired', 'cancelled', 'failed'] as const) expect(nextState(order(s), paid(500))).toBe('late');
    for (const s of ['paid', 'refunded', 'late'] as const) expect(nextState(order(s), paid(500))).toBe(s);
    expect(nextState(order('paid'), { kind: 'expired', cents: 0, currency: 'USD' })).toBe('paid');
    expect(nextState(order('paid'), { kind: 'refunded', cents: 0, currency: 'USD' })).toBe('refunded');
  });
  it('the database draft: operator only, locks the order, a repeat changes nothing, no browser grant, the page and the rule agree', () => {
    const m = read('supabase/migrations/2026_12_16_ops13c_console_payments.sql');
    expect(m).toContain("CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview', 'pass', 'trial'))");   // 'trial' kept: PRO-WEEK-1, so applying this draft later cannot drop it
    expect(m).not.toMatch(/TO (anon|authenticated)/); expect(m.match(/FOR UPDATE/g)!.length).toBe(2);
    expect(m).toContain("IF v_event IS NULL THEN RETURN 'repeat'; END IF;");
    for (const n of ['order_create', 'console_orders', 'console_order_adjust']) expect(m.slice(m.indexOf(`FUNCTION public.${n}(`))).toMatch(/^[\s\S]*?BEGIN\n  PERFORM public\.console_require_operator\(p_operator\);/);
    const app = read('console/app.ts');
    for (const [what, r] of Object.entries(ADJUST)) {
      const list = r.from.map(x => `'${x}'`);
      expect(app).toContain(`${what}: [${list.join(', ')}]`);
      expect(m).toContain(`o.state IN (${list.join(',')}) THEN '${r.to}'`);
    }
  });
  it('sample data: mark paid grants a pass and is logged; a paid order cannot be cancelled', async () => {
    const api = sampleApi(Date.parse('2026-12-15T15:00:00Z'));
    const o = await api.orders(); expect(o.live).toBe(false); expect(o.rows.slice(0, 2).map(r => r.state).sort()).toEqual(['late', 'underpaid']);
    const late = o.rows.find(r => r.state === 'late')!;
    await expect(api.orderAdjust(late.id, 'mark_paid', '')).rejects.toBeInstanceOf(Refused);
    await api.orderAdjust(late.id, 'mark_paid', 'late but whole');
    await expect(api.orderAdjust(late.id, 'cancel', 'no')).rejects.toBeInstanceOf(Refused);
    const h = await api.history(late.account); expect(h.found && h.rows.some(r => r.source === 'pass')).toBe(true);
    expect((await api.log(null))[0].action).toBe('order_paid');
  });
  it('a roll-back check file stands beside each new draft and ends by raising', () => {
    for (const f of ['ops13b_console_members_check.sql', 'ops13c_console_payments_check.sql', 'p4_member_events_check.sql']) {
      const c = read('supabase/tests/' + f);
      expect(c.trim().endsWith("RAISE EXCEPTION 'RESULT%', out;\nEND $$;")).toBe(true); expect(c).not.toMatch(/\bCOMMIT\b/i);
    }
  });
});

describe('walls', () => {
  const files = fs.readdirSync(path.join(root, 'console')).filter(f => f.endsWith('.ts'));
  it('the console imports nothing from the app but the sign-in bot check and its key guard, and never writes markup from data', () => {
    for (const f of files) {
      const c = read('console/' + f);
      for (const m of c.matchAll(/from '([^']+)'/g)) expect(`${f}: ${/^(\.\/|esbuild$|crypto$|fs$|path$|\.\.\/lib\/(botCheck|subscriberEmailParser|importPreview|social\/briefCaption)$|\.\.\/constants\/searchSite$|\.\.\/constants\/wherePlay$|\.\.\/constants\/reelOrder$|\.\.\/constants\/slowMail$|\.\.\/supabase\/functions\/_shared\/(switches|consoleGate|giftLink|openTimes)$|\.\.\/site\/config$)/.test(m[1])}`).toBe(`${f}: true`);
      expect(`${f}: ${/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(c)}`).toBe(`${f}: false`);
      // SESSION-1 (Ledger 12/17 3:45 PM): the operator's own session is the one thing kept on the device, and only live.ts keeps it.
      expect(`${f}: ${[...c.matchAll(/localStorage\.\w+\((\w+)/g)].every(m => f === 'live.ts' && m[1] === 'STORE') && (f === 'live.ts' || !/localStorage/.test(c))}`).toBe(`${f}: true`);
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

// BUG 12/17: SWITCHES answered 400 live. Every action the console page calls must reach a handler: a row in FUNCTIONS,
// or its own handler dispatched BEFORE the FUNCTIONS lookup (which answers 400 for any other name).
describe('console-pro: every action the page calls is handled', () => {
  const fs = require('fs') as typeof import('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'supabase', 'functions', 'console-pro', 'index.ts'), 'utf8');
  const live = fs.readFileSync(require('path').join(__dirname, '..', 'console', 'live.ts'), 'utf8');
  const lookup = src.indexOf('const make = ');
  const table = src.slice(src.indexOf('const FUNCTIONS'), src.indexOf('\n};', src.indexOf('const FUNCTIONS')));
  const names = [...new Set([...live.matchAll(/call(?:<[^>]*>)?\('([a-z_]+)'/g)].map(m => m[1]))];
  it.each(names)('%s', name => {
    const inTable = new RegExp(`\\n  ${name}: `).test(table);
    const early = src.indexOf(`body?.action === '${name}'`);
    expect(inTable || (early > 0 && early < lookup)).toBe(true);
  });
  it('the four own-handler actions are among them', () => {
    expect(names).toEqual(expect.arrayContaining(['switches', 'switch_set', 'import_write', 'result_correct', 'member_link', 'member_email', 'member_erase', 'unfinished_erase']));
  });
});

// AUTH-ID-1 (Ledger 12/17): the operator's screens are told apart at a glance.
describe('AUTH-ID-1: the operator gate', () => {
  const fs = require('fs') as typeof import('fs'), path = require('path') as typeof import('path');
  const rd = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  it('every screen before the console wears the operator band; no offer, no link', () => {
    const app = rd('console/app.ts'), copy = rd('console/copy.ts');
    const start = app.slice(app.indexOf('async function start()'));
    expect(start).not.toMatch(/\bshow\(/); expect((start.match(/\bgate\(f\)/g) ?? []).length).toBe(3);
    const g = copy.slice(copy.indexOf('  gate: {'), copy.indexOf('  pro: {'));
    for (const w of ["'Operator console'", "'For HitMaster staff. Members sign in at app.hitmasterzk.com.'", "'Sign in to the console'", "'Enter your 6-digit authenticator code'", "'From the authenticator app on your phone.'", "'Operator'"]) expect(g).toContain(w);
    expect(g).not.toMatch(/\bPro\b|free|https?:/i);
  });
});
