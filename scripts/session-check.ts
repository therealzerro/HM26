/**
 * SESSION-1 (Ledger 12/17 3:45 PM): sign-ins last, proved in a real browser with a made-up server. Nothing real is called.
 * WK=1 runs Safari's engine. Run with scripts/tap-check.ts after any change to a sign-in.
 *   npx tsx scripts/session-check.ts <member build dir> [picture dir]
 * It builds the console's live door against the sample address first (console/dist).
 */
import { execFileSync } from 'child_process';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { chromium, webkit, type BrowserContext, type Page, type Route } from 'playwright';
import { MEMBER_COPY } from '../constants/memberCopy';
import { sampleAnswer } from './member-sample';

const dir = process.argv[2], shots = process.argv[3]; const API = 'sample.supabase.co', DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
let bad = 0; const say = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok    ' : 'BROKEN'} ${name}${note ? ': ' + note : ''}`); };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
const send = (r: Route, status: number, x: unknown) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(x) });
const file = (r: Route, root: string, at: string) => { let f = path.join(root, decodeURIComponent(at)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html'); return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] ?? 'application/octet-stream', body: fs.readFileSync(f) }); };
const open = async (profile: string, on: (r: Route) => unknown): Promise<BrowserContext> => {
  const c = await (process.env.WK ? webkit : chromium).launchPersistentContext(profile, { viewport: { width: 390, height: 844 } }); await c.route('**/*', r => void on(r)); return c; };
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hm-session-'));
const has = async (p: Page, t: string | RegExp, ms = 15000) => { try { await p.getByText(t).first().waitFor({ timeout: ms }); return true; } catch { return false; } };

async function member(): Promise<void> {
  const ID = '00000000-0000-4000-8000-000000000001'; const token = (exp: number) => `${b64({ alg: 'x' })}.${b64({ sub: ID, exp, email: 'a@example.com' })}.x`;
  let spent = new Set<string>(), n = 0, renewals = 0, mails = 0, refused = false; const outs: string[] = [];
  const on = (r: Route) => { const q = r.request(), u = new URL(q.url());
    if (u.hostname === 'app.test') return file(r, dir, u.pathname); if (u.hostname !== API) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (u.pathname.endsWith('/otp')) { mails++; return send(r, 200, {}); }
    if (u.pathname.endsWith('/logout')) { outs.push(u.search); return r.fulfill({ status: 204, headers: CORS }); }
    if (u.pathname.endsWith('/token')) { const k = JSON.parse(q.postData() ?? '{}').refresh_token as string; renewals++;
      if (refused || spent.has(k)) return send(r, 400, { error_code: 'refresh_token_not_found' }); spent.add(k);
      return setTimeout(() => void send(r, 200, { access_token: token(now() + 3600), refresh_token: 'r' + ++n, expires_in: 3600, user: { id: ID, email: 'a@example.com' } }), 400); }
    if (u.pathname.includes('/profiles')) return send(r, 200, [{ home_stream: 'FL' }]);
    let b = {}; try { b = JSON.parse(q.postData() ?? '{}'); } catch { /* no body */ } return send(r, 200, sampleAnswer(u.pathname.split('/').pop()!, b, false)); };
  const profile = temp(); const put = (exp: number, key: string) => [JSON.stringify({ access_token: token(exp), refresh_token: key, expires_at: exp, user_id: ID, email: 'a@example.com' })];
  let c = await open(profile, on), p = await c.newPage();
  await p.goto('https://app.test/sign-in'); await p.evaluate(([s]) => localStorage.setItem('hm:member-session', s), put(now() + 3600, 'r0')); await p.goto('https://app.test/home'); await p.waitForTimeout(3000);
  await c.close(); c = await open(profile, on); p = await c.newPage(); await p.goto('https://app.test/home'); await p.waitForTimeout(4000);
  say('member: browser closed and reopened, still signed in', new URL(p.url()).pathname === '/home' && mails === 0);
  // Weeks later: the token ended long ago, and three tabs open at the same moment.
  await p.evaluate(([s]) => localStorage.setItem('hm:member-session', s), put(now() - 21 * DAY, 'old')); await c.close(); c = await open(profile, on); renewals = 0; spent = new Set();
  const tabs = await Promise.all([c.newPage(), c.newPage(), c.newPage()]); await Promise.all(tabs.map(t => t.goto('https://app.test/home'))); await tabs[0].waitForTimeout(6000);
  say('member: back after three weeks in three tabs, inside, no email', tabs.every(t => new URL(t.url()).pathname === '/home') && mails === 0 && await tabs[0].evaluate(() => JSON.parse(localStorage.getItem('hm:member-session')!).expires_at * 1000 > Date.now()), `${renewals} renewal, ${mails} emails`);
  await tabs[0].evaluate(([s]) => localStorage.setItem('hm:member-session', s), put(now() - DAY, 'gone')); await tabs[1].close(); await tabs[2].close(); refused = true; p = tabs[0];
  await p.goto('https://app.test/home'); say('member: a session that really ended says so', await has(p, 'You were signed out on this browser.') && await has(p, 'Check your email', 10) === false, new URL(p.url()).pathname);
  if (shots) await p.screenshot({ path: path.join(shots, 'member_ended_390.png') });
  await p.locator('input').last().fill('a@example.com'); await p.getByText(MEMBER_COPY.sendButton, { exact: true }).last().click(); say('member: the Safari or Chrome line', await has(p, 'Tip: open this in Safari or Chrome to stay signed in.'));
  if (shots) await p.screenshot({ path: path.join(shots, 'member_check_email_390.png') });
  await p.goto('https://app.test/sign-in'); await p.waitForTimeout(2000); say('member: the line shows once', !(await has(p, 'You were signed out on this browser.', 1500)));
  await c.close(); fs.rmSync(profile, { recursive: true, force: true });
}

async function operator(): Promise<void> {
  execFileSync('npx', ['tsx', 'console/build.ts'], { stdio: 'ignore', env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: `https://${API}`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sample', EXPO_PUBLIC_TURNSTILE_SITE_KEY: '0x4AAAAAAAAAAAAAAAAAAAAA' } });
  const dist = path.join(__dirname, '..', 'console', 'dist');
  let codeAt = 0, n = 0, mails = 0, renewals = 0, down = false; const asked: string[] = [], outs: string[] = [];
  const token = (life: number) => `${b64({ alg: 'x' })}.${b64({ exp: now() + life, n: ++n, aal: codeAt ? 'aal2' : 'aal1', amr: [{ method: 'otp', timestamp: now() }, ...(codeAt ? [{ method: 'totp', timestamp: codeAt }] : [])] })}.x`;
  const on = (r: Route) => { const q = r.request(), u = new URL(q.url());
    if (u.hostname === 'console.test') return file(r, dist, u.pathname); if (u.hostname !== API) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS }); if (down) return send(r, 503, {});
    const at = u.pathname, b = JSON.parse(q.postData() || '{}') as Record<string, unknown>;
    if (at.endsWith('/otp')) { mails++; return send(r, 200, {}); } if (at.endsWith('/logout')) { outs.push(u.search); return r.fulfill({ status: 204, headers: CORS }); }
    if (at.endsWith('/token')) { renewals++; return send(r, 200, { access_token: token(3600), refresh_token: 'r' + n }); }
    if (at.endsWith('/user')) return send(r, 200, { id: 'op', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] });
    if (at.endsWith('/challenge')) return send(r, 200, { id: 'c1' });
    if (at.endsWith('/factors/f1/verify')) { if (b.code !== '123456') return send(r, 422, {}); codeAt = now(); return send(r, 200, { access_token: token(3600), refresh_token: 'r' + n }); }
    if (at.endsWith('/verify')) return send(r, 200, { access_token: token(3600), refresh_token: 'r' + n });
    if (!at.endsWith('/console-pro')) return send(r, 404, {});
    asked.push(String(b.action)); if (!codeAt) return send(r, 401, { error: 'no_second_factor' }); if (now() - codeAt > 86_400) return send(r, 401, { error: 'second_factor_too_old' });
    if (b.action === 'whoami') return send(r, 200, { account: 'op-sampl' });
    if (b.action === 'switches') return send(r, 200, { rows: [{ key: 'import_write', code: 'import write', does: 'Lets the import write.', read: 'run', where: 'the import', in_code: null, on: true, changed_at: null, changed_by: null, check: [] }] });
    if (b.action === 'switch_set') return now() - codeAt > 120 ? send(r, 422, { error: 'Enter a new authenticator code.' }) : send(r, 200, { ok: true });
    return send(r, 200, null); };
  const profile = temp(); let c = await open(profile, on), p = await c.newPage();
  const code = async (v = '123456') => { await p.locator('input[inputmode="numeric"]').last().fill(v); };
  await p.goto('https://console.test/#token_hash=SECRETHASH0123456789&type=email'); await p.getByRole('button', { name: 'Sign me in' }).click();
  await code(); await p.getByRole('button', { name: 'Verify' }).click(); say('console: email link, then the code, then in', await has(p, 'Signed in as operator'));
  if (shots) await p.screenshot({ path: path.join(shots, 'console_header_390.png') });
  await c.close(); c = await open(profile, on); p = await c.newPage(); await p.goto('https://console.test/');
  say('console: browser closed and reopened, straight in', await has(p, 'Signed in as operator') && mails === 0);
  codeAt = now() - 86_500; await p.reload(); const heading = await has(p, 'Enter your 6-digit authenticator code');
  say('console: 24 hours after the last code it asks for the code, not an email', heading && mails === 0 && !(await p.getByText('Sign in to the console').count()));
  if (shots) await p.screenshot({ path: path.join(shots, 'console_24h_code_390.png') });
  await code(); await p.getByRole('button', { name: 'Verify' }).click(); await has(p, 'Signed in as operator');
  codeAt = now() - 3600; await p.getByRole('navigation').getByRole('button', { name: 'Settings' }).click(); await p.getByRole('button', { name: 'Turn off' }).click();
  const form = p.locator('form.reason'); await form.locator('input').first().fill('sample reason'); await code('000000'); await form.getByRole('button', { name: 'Confirm' }).click();
  const wrong = await has(p, 'That code was not accepted. Nothing was changed.'); const before = asked.filter(a => a === 'switch_set').length;
  if (shots) await p.screenshot({ path: path.join(shots, 'console_switch_code_390.png') });
  await code(); await form.getByRole('button', { name: 'Confirm' }).click(); await p.waitForTimeout(1500);
  say('console: a switch asks for a fresh code; a wrong one changes nothing', wrong && before === 0 && asked.filter(a => a === 'switch_set').length === 1 && now() - codeAt < 60);
  const age = (hours: number, spoil = false) => p.evaluate(([d, s]) => { const k = 'hm_console_session', v = JSON.parse(localStorage.getItem(k)!); v.since = Date.now() - Number(d) * 36e5; if (s) v.access_token = 'x.' + btoa('{"exp":1}') + '.x'; localStorage.setItem(k, JSON.stringify(v)); }, [hours, spoil] as const);
  await age(23, true); renewals = 0; await p.reload(); say('console: hour 23 renews by itself, no email', await has(p, 'Signed in as operator') && renewals === 1 && mails === 0, `${renewals} renewal`);
  down = true; await p.reload(); const waits = await has(p, 'You are still signed in on this device.'); down = false; await p.getByRole('button', { name: 'Try again' }).click(); say('console: a server that is down does not sign out', waits && await has(p, 'Signed in as operator'));
  await age(25); await p.reload(); say('console: hour 25 asks for the email link', await has(p, 'Sign in to the console'));
  await age(1).catch(() => undefined); await p.reload(); await p.getByRole('navigation').getByRole('button', { name: 'Settings' }).click(); await p.getByRole('tab', { name: 'Session' }).click(); await p.getByRole('button', { name: 'Sign me out everywhere' }).click(); await has(p, 'Closed.'); const gone = await p.evaluate(() => localStorage.getItem('hm_console_session'));
  say('console: sign out everywhere ends every device and clears this one', outs.at(-1) === '?scope=global' && gone === null);
  await c.close(); fs.rmSync(profile, { recursive: true, force: true });
}

(async () => { if (shots) fs.mkdirSync(shots, { recursive: true }); await member(); await operator(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
