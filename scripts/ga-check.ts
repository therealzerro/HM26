/**
 * GA-1 proof: what Google's own file really sends from the three hosts. Nothing leaves this machine: every request is answered here,
 * every hit is caught and read. Sample rows only.
 *   curl -so <gtag.js> "https://www.googletagmanager.com/gtag/js?id=G-LL3MX5M9BM"
 *   EXPO_PUBLIC_ANALYTICS_LIVE=1 EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample bash scripts/build-member-web.sh <member-dir>
 *   npx tsx scripts/ga-check.ts <gtag.js> <member-dir>
 */
import fs from 'fs';
import path from 'path';
import { chromium, type BrowserContext, type Page } from 'playwright';
process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { buildJoin } from '../join/build';
import { buildSite } from '../site/build';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { sampleAnswer, today } from './member-sample';

const [gtagFile, dir] = process.argv.slice(2);
const SITE_H = SEARCH_SITE_HOST, JOIN_H = `join.${SITE_H}`, APP_H = `app.${SITE_H}`;
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const join = buildJoin({ analytics: true });
const site = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), analytics: true });
interface Hit { name: string; dl: string; dr: string; dt: string; cid: string; raw: string }
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = `${b64({ alg: 'x' })}.${b64({ sub: '00000000-0000-4000-8000-000000000001', exp: 4e9, email: 'secretmail@example.com' })}.x`;

async function world(ctx: BrowserContext) {
  const hits: Hit[] = []; const tags: string[] = []; const all: string[] = [];
  await ctx.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    const cors = { 'Access-Control-Allow-Origin': q.headers().origin ?? '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Credentials': 'true' };
    const json = (b: unknown) => r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (u.hostname.endsWith('googletagmanager.com') && u.pathname === '/gtag/js') { tags.push(q.frame().url()); return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(gtagFile) }); }
    if (/google|doubleclick/.test(u.hostname)) {
      all.push(q.url() + '\n' + (q.postData() ?? '') + '\n' + (q.headers().referer ?? ''));
      for (const line of (q.postData() ?? '').split('\n').filter(x => x.includes('en=')).concat(u.searchParams.has('en') ? [''] : [])) {
        const p = new URLSearchParams(u.search + '&' + line); hits.push({ name: p.getAll('en').pop()!, dl: p.getAll('dl').pop() ?? '', dr: p.get('dr') ?? '', dt: p.getAll('dt').pop() ?? '', cid: p.get('cid') ?? '', raw: p.toString() });
      }
      return r.fulfill({ status: 204, headers: cors });
    }
    if (u.hostname === 'challenges.cloudflare.com') return r.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render:function(b,o){setTimeout(function(){o.callback("t")},50);return 1},reset:function(){}};window.hmTs&&window.hmTs();' });
    if (u.hostname === 'sample.supabase.co') {
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (u.pathname.endsWith('/verify')) return json({ access_token: token, refresh_token: 'r', expires_in: 3600, user: { id: '00000000-0000-4000-8000-000000000001', email: 'secretmail@example.com' } });
      if (u.pathname.includes('/profiles')) return json([{ home_stream: 'FL' }]);
      let body = {}; try { body = JSON.parse(q.postData() ?? '{}'); } catch { /* none */ }
      return json(sampleAnswer(u.pathname.split('/').pop()!, body, false));
    }
    if (u.hostname === JOIN_H && (u.pathname === '/login-link' || u.pathname === '/lead')) return json({ ok: true });
    if (u.hostname === SITE_H || u.hostname === JOIN_H) {
      const src = u.hostname === SITE_H ? site : join, f = u.pathname.slice(1).replace(/\/$/, '/index.html') || 'index.html';
      const body = src.files[f] ?? (src.assets[f] ? fs.readFileSync(src.assets[f]) : null);
      const csp = u.hostname === JOIN_H ? { 'Content-Security-Policy': /Content-Security-Policy: (.*)/.exec(join.files['_headers'])![1] } : undefined;
      return body === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ body, headers: csp, contentType: TYPES[path.extname(f)] ?? 'text/plain' });
    }
    if (u.hostname === APP_H) {
      let f = path.join(dir, decodeURIComponent(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' });
    }
    return r.abort();
  });
  return { hits, tags, all };
}

let failed = 0;
const say = (ok: boolean, what: string, more = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${more ? `  ${more}` : ''}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const w = await world(ctx);
  const settle = (p: Page, ms = 6500) => p.waitForTimeout(ms);   // Google's file holds hits for up to 5 seconds
  const p = await ctx.newPage(); const errs: string[] = []; p.on('console', m => { if (m.type() === 'error' && /Content Security/i.test(m.text())) errs.push(m.text().slice(0, 160)); });

  await p.goto(`https://${SITE_H}/?utm_source=news&token=SECRETQ&email=secretmail@example.com#SECRETFRAG`, { referer: 'https://l.facebook.com/l.php?u=SECRETREF' }); await settle(p);
  say(w.tags.length === 1, 'site page: the tag loads once');
  say(w.hits.filter(h => h.name === 'page_view').length === 1, 'site page: one page view', w.hits.map(h => `${h.name} ${h.dl} <- ${h.dr}`).join(' | '));
  const cid = w.hits[0]?.cid;

  let n = w.hits.length; w.tags.length = 0;
  await p.goto(`https://${JOIN_H}/?src=fb_page&k=SECRETKEY`); await settle(p, 3000);
  await p.locator('#e').fill('secretmail@example.com'); await p.locator('form button[type=submit]').click(); await p.locator('[data-done]:visible').waitFor(); await settle(p);
  let j = w.hits.slice(n); say(w.tags.length === 1 && j.some(h => h.name === 'page_view'), 'join page: the tag and a page view', j.map(h => `${h.name} ${h.dl}`).join(' | '));
  say(j.filter(h => h.name === 'join_submit').length === 1 && !j.some(h => h.name === 'join_account_click'), 'join page: join_submit once, after the list form is accepted');
  n = w.hits.length; await p.goto(`https://${JOIN_H}/?src=fb_page`); await p.waitForTimeout(1500); const to = await p.locator('a.btn[data-acc]').getAttribute('href');
  await p.evaluate(() => document.addEventListener('click', e => e.preventDefault())); await p.locator('a.btn[data-acc]').click(); await settle(p); j = w.hits.slice(n);
  say(j.filter(h => h.name === 'join_account_click').length === 1 && !j.some(h => h.name === 'join_submit') && to === '/login/?src=fb_page', 'join page: the account door counts apart, and keeps the source tag', String(to));
  n = w.hits.length; await p.goto(`https://${JOIN_H}/login/?src=fb_page`); await settle(p, 1500);
  await p.locator('#e').fill('secretmail@example.com'); await p.locator('form button[type=submit]').click(); await p.getByRole('button', { name: 'Send it again' }).waitFor(); await settle(p);
  say(!w.hits.slice(n).some(h => h.name === 'join_submit'), 'join /login/: asking for a link is not a join_submit');
  say(errs.length === 0, 'join page: its security policy lets the tag work', errs[0] ?? '');

  n = w.hits.length; w.tags.length = 0;
  await p.goto(`https://${APP_H}/auth-callback?claim=5ec4e75ec4e75ec4e75ec4e7#token_hash=SECRETHASH0123456789&type=email`); await p.getByText('Sign me in').first().waitFor(); await settle(p, 5000);
  say(w.tags.length === 0 && (await p.evaluate(() => [...document.scripts].filter(s => /googletagmanager/.test(s.src)).length)) === 0, 'return page: no tag while it waits for the tap, five seconds in');
  say(w.hits.length === n, 'return page: nothing sent');
  await p.getByText('Sign me in').first().click(); await settle(p, 9000);
  const a = w.hits.slice(n); say(a.filter(h => h.name === 'sign_in_complete').length === 1, 'after the tap, on the next screen: sign_in_complete once', a.map(h => `${h.name} ${h.dl}`).join(' | '));

  for (const [at, want] of [['/home', '/home'], ['/results/florida', '/results/state'], [`/number?date=${today}&board=allday&n=2`, '/number'], ['/draws?n=580', '/draws'], ['/claim?k=5ec4e75ec4e75ec4e75ec4e7', '/claim']] as const) {
    n = w.hits.length; await p.goto(`https://${APP_H}${at}`); await settle(p, 8000);
    const v = w.hits.slice(n); say(v.length === 1 && v.filter(h => h.name === 'page_view').every(h => h.dl === `https://${APP_H}${want}`), `app ${at.split('?')[0]}: sent as ${want}`, v.map(h => `${h.name} ${h.dl} "${h.dt}"`).join(' | '));
  }
  n = w.hits.length; await p.goto(`https://${APP_H}/home`); await p.waitForTimeout(4000); await p.getByText('Free · See Pro').first().click(); await p.waitForTimeout(800);
  // leaving at once: the event must still get out
  const door = p.locator('[aria-modal=true] [role=link]').first(); await door.click(); await settle(p);
  say(w.hits.slice(n).filter(h => h.name === 'pro_offer_click').length === 1, 'app: pro_offer_click once', w.hits.slice(n).map(h => h.name).join(', '));

  // Stays on the page: a hit sent while a page is being left does not reach this tool, though a real server gets it (tried 12/17, leaving after 0.8 s).
  n = w.hits.length; await p.goto(`https://${SITE_H}/pro/`); await p.evaluate(() => document.addEventListener('click', e => e.preventDefault())); await p.locator('a[data-pro]:visible').first().click(); await settle(p);
  say(w.hits.slice(n).filter(h => h.name === 'pro_offer_click').length === 1, 'site /pro/: pro_offer_click once', w.hits.slice(n).map(h => h.name).join(', '));

  say(!!cid && new Set(w.hits.map(h => h.cid)).size === 1, 'one visitor across site, join and app', `${new Set(w.hits.map(h => h.cid)).size} id`);
  const ck = (await ctx.cookies()).filter(c => c.name.startsWith('_ga')); say(ck.length > 0 && ck.every(c => c.domain === `.${SITE_H}`), 'the cookie is set on the root domain', ck.map(c => c.name.slice(0, 4)).join(', '));
  const leak = w.all.filter(x => /SECRET|secretmail|5ec4e75e|token_hash|580|florida/i.test(decodeURIComponent(x)));
  say(leak.length === 0, 'no code, key, email, number or state in any request to Google, its headers included', leak[0]?.slice(0, 300) ?? '');
  const names = [...new Set(w.hits.map(h => h.name))]; console.log('      events seen:', names.join(', '));
  say(names.every(x => ['page_view', 'join_submit', 'join_account_click', 'sign_in_complete', 'pro_offer_click', 'user_engagement', 'session_start', 'first_visit'].includes(x)), 'no event but ours and Google\'s own session marks');
  await ctx.close();

  for (const [label, init] of [['Global Privacy Control', "Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true})"], ['Do Not Track', "Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'})"]] as const) {
    const c2 = await b.newContext(); await c2.addInitScript(init); const w2 = await world(c2); const q = await c2.newPage();
    for (const u of [`https://${SITE_H}/`, `https://${JOIN_H}/`, `https://${APP_H}/sign-in`]) { await q.goto(u); await q.waitForTimeout(3500); }
    say(w2.tags.length === 0 && w2.all.length === 0 && (await c2.cookies()).length === 0, `${label} on: no tag, no hit, no cookie on any host`); await c2.close();
  }
  const con = path.join(__dirname, '..', 'console', 'dist'); if (fs.existsSync(con)) say(!fs.readdirSync(con).some(f => /googletagmanager|google-analytics/.test(fs.readFileSync(path.join(con, f), 'utf8'))), 'console: no tag in any built file');
  await b.close(); console.log(failed ? `${failed} FAILED` : 'ALL PASS'); process.exit(failed ? 1 : 0);
})();
