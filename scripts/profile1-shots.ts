/**
 * PROFILE-1 pictures at 390 (Ledger 12/17 2:35 AM ET). SAMPLE rows only: no sign-in, no server, no real member.
 * The stand-in photo is drawn here (shapes, no person).
 *
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co … bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/profile1-shots.ts <built-dir> docs/profile1
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium, type Page } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [dir, out, only] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: profile1-shots.ts <built-dir> <out-dir> [only these]'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

type Shot = { name: string; photo: boolean; pro: boolean; week?: boolean; act?: (p: Page) => Promise<void>; full?: boolean };
const SHOTS: Shot[] = [
  { name: '01_profile_free_initials', photo: false, pro: false },
  { name: '02_profile_trial_photo', photo: true, pro: true, week: true },
  { name: '03_profile_pro_photo', photo: true, pro: true },
  { name: '04_contact_support_form', photo: false, pro: false, full: true, act: async p => { await p.getByText('Contact Support', { exact: true }).click(); await p.getByRole('textbox').fill('The sign-in link opens, but I am not signed in.'); } },
  { name: '05_contact_support_sent', photo: false, pro: false, full: true, act: async p => { await p.getByText('Contact Support', { exact: true }).click(); await p.getByRole('textbox').fill('The sign-in link opens, but I am not signed in.'); await p.getByText('Send', { exact: true }).click(); await p.waitForTimeout(600); } },
  { name: '06_change_email_request', photo: false, pro: true, act: async p => { await p.getByText('Change email', { exact: true }).first().click(); await p.waitForTimeout(400); } },
  // OPEN-TIMES-1: the Pro member's own switch for the day's 18 by email, as it starts and after the press
  { name: '07_p1_off', photo: false, pro: true, act: async p => { await p.getByTestId('p1-switch').scrollIntoViewIfNeeded(); } },
  { name: '08_p1_on', photo: false, pro: true, act: async p => { await p.getByTestId('p1-button').click(); await p.getByTestId('p1-switch').scrollIntoViewIfNeeded(); } },
];

(async () => {
  await new Promise<void>(r => server.listen(0, r));
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  // the stand-in photo: shapes only
  const draw = await browser.newPage({ viewport: { width: 256, height: 256 } });
  await draw.setContent('<body style="margin:0;background:linear-gradient(135deg,#14B8A6,#7C5CFF)"><div style="position:absolute;left:68px;top:68px;width:120px;height:120px;border-radius:50%;background:#FBBF24"></div></body>');
  const photo = await draw.screenshot({ type: 'png' }); await draw.close();
  for (const s of SHOTS.filter(x => !only || x.name.includes(only))) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.clock.setFixedTime(new Date(today + 'T15:00:00Z'));
    await ctx.addInitScript(() => {
      localStorage.setItem('hm:theme-mode', 'dark');
      localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample.member@example.com' }));
    });
    const sent: string[] = [];
    await ctx.route(u => u.hostname.endsWith('supabase.co'), async route => {
      const u = new URL(route.request().url()), fn = u.pathname.split('/').pop();
      const json = (x: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.pathname === '/auth/v1/user') return json({ id: '00000000-0000-4000-8000-000000000001', created_at: '2026-11-04T15:00:00Z' });
      if (u.pathname.startsWith('/storage/v1/') && route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: photo });
      if (u.pathname.startsWith('/storage/v1/object/sign/')) return s.photo ? json({ signedURL: '/object/sign/member-photos/sample/photo?token=sample' }) : json({ error: 'not_found' }, 400);
      if (u.pathname.startsWith('/storage/v1/object/sign') === false && u.pathname.startsWith('/storage/v1/')) return route.fulfill({ status: 200, contentType: 'image/png', body: photo });
      if (fn === 'member_support_send') { sent.push(route.request().postData() ?? ''); return json({ ok: true, email: 'sample.member@example.com' }); }
      const body = (() => { try { return JSON.parse(route.request().postData() ?? '{}'); } catch { return {}; } })();
      const a = sampleAnswer(fn, body, s.pro) as Record<string, unknown> | null;
      if (fn === 'member_access' && a && typeof a === 'object') return json({ ...a, pro_week: s.week ? { until: new Date(Date.parse(today + 'T12:00:00Z') + 4 * 86_400_000).toISOString() } : null });
      return json(a);
    });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const page = await ctx.newPage(); const errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.goto(base + '/my-account', { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    if (s.act) await s.act(page).catch(e => errs.push('act: ' + String(e).slice(0, 160)));
    await page.waitForTimeout(400);
    // the form sits in the Account section near the bottom: put it on the screen
    if (s.full) await page.evaluate(() => { const t = Array.from(document.querySelectorAll('[role=header], div')).find(e => /^(Contact support|Sent\.)/.test((e.textContent ?? '').trim())); (t as HTMLElement | undefined)?.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, `${s.name}_390.png`) });
    const text = await page.evaluate(() => document.body.innerText);
    console.log(JSON.stringify({ shot: s.name, errors: errs, sent: sent.length, mailto: /mailto:/.test(await page.content()), since: /Member since November 2026/.test(text), plan: (text.match(/Plan: [^\n]+/) ?? [''])[0] }));
    await ctx.close();
  }
  await browser.close(); server.close();
})();
