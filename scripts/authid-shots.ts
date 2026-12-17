/**
 * AUTH-ID-1 pictures: every screen a person meets on the way in, side by side. SAMPLE only: no server is asked, every
 * answer is made up here, and no address is shown.
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample bash scripts/build-member-web.sh <member-dir>
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample EXPO_PUBLIC_TURNSTILE_SITE_KEY=sample000000000000000000 npm run console:build
 *   npx tsx scripts/authid-shots.ts <member-dir> <out-dir> [--wide]
 * Also reports sideways scroll and the filled buttons of each screen (at most one).
 */
import fs from 'fs';
import path from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { buildJoin } from '../join/build';

const [memberDir, out] = process.argv.slice(2);
if (!memberDir || !out) { console.error('usage: authid-shots.ts <member-dir> <out-dir> [--wide]'); process.exit(1); }
const wide = process.argv.includes('--wide');
const consoleDir = path.join(__dirname, '..', 'console', 'dist');
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json' };
const EMAIL = 'you@example.com', HASH = 'sample_0123456789abcdef0123456789abcdef';
process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
const join = (proWeek: boolean) => buildJoin({ proWeek });

type Host = 'member' | 'join' | 'joinweek' | 'console';
interface Shot { name: string; title: string; host: Host; path: string; seen?: boolean; factors?: 'verified' | 'none'; ses?: boolean; week?: boolean; act?: (p: Page) => Promise<void> }
const sendMember = async (p: Page) => { await p.getByLabel('Email address').last().fill(EMAIL); await p.getByRole('button').filter({ hasText: /Email me|Create my|Get 7 days/ }).last().click(); await p.getByText('Check your email').first().waitFor(); };
export const SHOTS: Shot[] = [
  { name: '01_join_list', title: 'Join page: the email list', host: 'join', path: '/' },
  { name: '02_join_login', title: 'Join page: the web app door', host: 'join', path: '/login/' },
  { name: '02b_join_login_signin', title: 'Join page: sign-in side', host: 'join', path: '/login/?mode=signin' },
  { name: '02c_join_login_week', title: 'Join page, offer open', host: 'joinweek', path: '/login/' },
  { name: '02d_join_sent', title: 'Join page: check your email', host: 'join', path: '/login/', act: async p => { await p.locator('#e').fill(EMAIL); await p.locator('form button[type=submit]').click(); await p.getByText('Send it again').waitFor(); } },
  { name: '03_app_create', title: 'Web app: create account', host: 'member', path: '/sign-in' },
  { name: '03b_app_create_week', title: 'Create account, offer open', host: 'member', path: '/sign-in', week: true },
  { name: '04_app_signin', title: 'Web app: sign in', host: 'member', path: '/sign-in', seen: true },
  { name: '05_sent_new', title: 'Check your email, new', host: 'member', path: '/sign-in', act: sendMember },
  { name: '06_sent_returning', title: 'Check your email, returning', host: 'member', path: '/sign-in', seen: true, act: sendMember },
  { name: '07_tap', title: 'The tap page', host: 'member', path: `/auth-callback#token_hash=${HASH}&type=email` },
  { name: '08_expired', title: 'Link used or expired', host: 'member', path: '/auth-callback#error=access_denied&error_code=otp_expired' },
  { name: '09_console_signin', title: 'Operator: sign-in', host: 'console', path: '/' },
  { name: '10_console_tap', title: 'Operator: the tap page', host: 'console', path: `/#token_hash=${HASH}&type=email` },
  { name: '11_console_code', title: 'Operator: second step', host: 'console', path: '/', ses: true, factors: 'verified' },
];
const FILLED = `(() => [...document.querySelectorAll('[role=button],[role=link],a,button')].filter(e => {
  const r = e.getBoundingClientRect(), s = getComputedStyle(e), m = /rgba?\\(([^)]+)\\)/.exec(s.backgroundColor);
  if (!m || r.height < 40 || r.width < 90 || s.visibility === 'hidden' || e.closest('#hmf')) return false;
  const c = m[1].split(',').map(Number), a = c[3] === undefined ? 1 : c[3], hi = Math.max(...c.slice(0, 3)), lo = Math.min(...c.slice(0, 3));
  return a > 0.85 && hi > 130 && (hi - lo > 60 || lo > 200);
}).map(e => (e.textContent || '').trim()))()`;

async function shoot(b: Browser, s: Shot, w: number): Promise<string> {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 800 }, deviceScaleFactor: w < 600 ? 2 : 1, isMobile: w < 600 });
  const p = await ctx.newPage();
  const j = s.host === 'join' || s.host === 'joinweek' ? join(s.host === 'joinweek') : null;
  const host = 'https://way-in.test';
  await p.route('**/*', async r => {
    const u = new URL(r.request().url());
    const json = (body: unknown) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(body) });
    if (u.pathname === '/login-link') return json({ ok: true });
    // The bot check, pretend: it passes at once.
    if (u.hostname === 'challenges.cloudflare.com') return r.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render:function(b,o){setTimeout(function(){o.callback("t")},50);return 1},reset:function(){}};window.hmTs&&window.hmTs();' });
    if (u.origin !== host) {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
      if (u.pathname.endsWith('/rpc/pro_week_window')) return json({ open: s.week === true });
      if (u.pathname.endsWith('/auth/v1/user')) return json({ factors: s.factors === 'verified' ? [{ id: 'f', status: 'verified', factor_type: 'totp' }] : [] });
      if (u.hostname === 'sample.supabase.co') return json({});
      return r.abort();
    }
    let body: Buffer | string | null = null, ext = path.extname(u.pathname);
    if (j) { const f = u.pathname.replace(/^\//, '').replace(/\/$/, '/index.html') || 'index.html'; body = j.files[f] ?? (j.assets[f] ? fs.readFileSync(j.assets[f]) : null); if (!ext) ext = '.html'; }
    else {
      const dir = s.host === 'console' ? consoleDir : memberDir; let f = path.join(dir, decodeURIComponent(u.pathname));
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(f + '.html') ? f + '.html' : path.join(dir, 'index.html');
      ext = path.extname(f); body = fs.readFileSync(f);
    }
    return body === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ body, contentType: TYPES[ext] ?? 'application/octet-stream' });
  });
  await p.addInitScript(([seen, ses]) => { if (seen) localStorage.setItem('hm_member_seen', '1'); if (ses) sessionStorage.setItem('hm_console_session', JSON.stringify({ access_token: 'a', refresh_token: 'b' })); }, [!!s.seen, !!s.ses]);
  await p.goto(host + s.path); await p.waitForTimeout(s.host === 'member' ? 3000 : 700);
  if (s.act) { await s.act(p); await p.waitForTimeout(600); }
  const file = path.join(out, `${s.name}__${w}.png`);
  // A web app page scrolls inside itself: make the window as tall as its content, so the picture is whole.
  const tall = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('div')].filter(d => /auto|scroll/.test(getComputedStyle(d).overflowY)).map(d => d.scrollHeight + d.getBoundingClientRect().top)));
  await p.setViewportSize({ width: w, height: Math.max(w < 600 ? 844 : 800, Math.ceil(tall)) }); await p.waitForTimeout(300);
  await p.screenshot({ path: file });
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const filled = await p.evaluate(FILLED) as string[];
  console.log(`${s.name} @${w}: sideways ${over}, filled ${filled.length} ${JSON.stringify(filled)}`);
  await ctx.close();
  return file;
}

async function sheet(b: Browser, shots: { title: string; file: string }[], w: number, to: string) {
  const p = await b.newPage({ viewport: { width: shots.length * (w + 24) + 24, height: 900 } });
  await p.setContent(`<body style="margin:0;background:#fff;font:700 20px system-ui;display:flex;gap:24px;padding:24px;align-items:flex-start">${shots.map(s => `<div style="width:${w}px"><div style="height:44px">${s.title}</div><img style="width:${w}px;border:1px solid #999;display:block" src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}"></div>`).join('')}</body>`);
  await p.waitForTimeout(400); await p.screenshot({ path: to, fullPage: true }); await p.close();
}

if (require.main === module) void (async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const done: { title: string; file: string }[] = [];
  for (const s of SHOTS) done.push({ title: s.title, file: await shoot(b, s, 390) });
  await sheet(b, done, 390, path.join(out, 'sheet_390.png'));
  // The two emails: light, dark, pictures off, at 390 and 600.
  const mails: { title: string; file: string }[] = [];
  for (const [f, label] of [['signup_email_template', 'First sign-in'], ['signin_email_template', 'Returning']] as const) for (const w of [390, 600]) for (const look of ['light', 'dark', 'pictures off'] as const) {
    const p = await b.newPage({ viewport: { width: w, height: 400 }, deviceScaleFactor: 2, colorScheme: look === 'dark' ? 'dark' : 'light' });
    await p.route('**/anchor.jpg', r => look === 'pictures off' ? r.abort() : r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(__dirname, '..', 'join/assets/anchor.jpg')) }));
    await p.setContent(fs.readFileSync(path.join(__dirname, '..', 'docs', f + '.html'), 'utf8').replace('{{ .Token }}', '123456').replace('{{ .RedirectTo }}', 'https://way-in.test/'));
    await p.waitForTimeout(200);
    const file = path.join(out, `mail_${f.split('_')[0]}_${look.replace(' ', '_')}__${w}.png`);
    await p.screenshot({ path: file, fullPage: true });
    console.log(`mail ${f} ${look} @${w}: sideways ${await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}`);
    mails.push({ title: `${label}, ${look}, ${w}`, file }); await p.close();
  }
  await sheet(b, mails.filter(x => x.title.endsWith('390')), 390, path.join(out, 'sheet_mail_390.png'));
  await sheet(b, mails.filter(x => x.title.endsWith('600')), 600, path.join(out, 'sheet_mail_600.png'));
  if (wide) { const ws = []; for (const s of SHOTS.filter(x => ['03_app_create', '04_app_signin', '09_console_signin'].includes(x.name))) ws.push({ title: s.title, file: await shoot(b, s, 1280) }); await sheet(b, ws, 1280, path.join(out, 'sheet_1280.png')); }
  await b.close();
})();
