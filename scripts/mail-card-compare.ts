/**
 * MAIL-DESIGN-1 item 12 (a): the app's Slates Grid cards (left) beside the same numbers in each kind of email (right), same width. SAMPLE rows.
 *   EXPO_PUBLIC_SUPABASE_URL=https://sample.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sample bash scripts/build-member-web.sh <built-dir>
 *   npx tsx scripts/mail-card-compare.ts <built-dir> docs/mail_card
 * Prints what differs in the parts a card is made of: colours, letter sizes, the words.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { chromium, type Page } from 'playwright';
import { CARD_FILL, buildMail, type MailId, type Scored } from '../lib/mail1';
import { sampleCtx } from './mail1-sample';
import { sampleAnswer, today } from './member-sample';

const [dir, out] = process.argv.slice(2); if (!dir || !out) { console.error('usage: mail-card-compare.ts <built-dir> <out-dir>'); process.exit(1); }
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((q, r) => { const p = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
type Row = { slate_date: string; scope: string; rank: number; posted_order: string; energy_score: number; signal_box: number; signal_pburst: number; signal_co: number; signal_burst: number };
const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100);
const rows = (sampleAnswer('member_boards', { p_from: today, p_to: today }, true) as Row[]).filter(r => r.slate_date === today);
const of = (scope: string): Scored[] => rows.filter(r => r.scope === scope).sort((a, b) => a.rank - b.rank).map(r => ({ n: r.posted_order, score: r.energy_score, b: pct(r.signal_box), p: pct(r.signal_pburst), c: pct(r.signal_co), d: pct(r.signal_burst) }));
/** Every word of a card with its size and colour, in reading order. */
const PARTS = `(sel => [...document.querySelectorAll(sel)].map(card => { const w = document.createTreeWalker(card, 4), a = []; for (let t; (t = w.nextNode());) { const s = t.nodeValue.replace(/[\\s\\u00a0]+/g, ' ').trim(); if (!s || t.parentElement.closest('[data-slate-stamp]')) continue; const c = getComputedStyle(t.parentElement); a.push([s, c.fontSize, c.color, c.letterSpacing].join(' ')); } const r = card.getBoundingClientRect(); return { words: a, w: Math.round(r.width), h: Math.round(r.height), radius: getComputedStyle(card).borderRadius }; }))`;
type Part = { words: string[]; w: number; h: number; radius: string };

(async () => {
  await new Promise<void>(r => server.listen(0, r)); fs.mkdirSync(out, { recursive: true });
  const base = `http://localhost:${(server.address() as { port: number }).port}`, browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: 'dark' });
  await ctx.clock.install({ time: new Date(today + 'T12:55:00Z') });
  await ctx.addInitScript(() => { localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample.member@example.com' })); });
  await ctx.route(u => u.hostname.endsWith('supabase.co'), r => { let b = {}; try { b = JSON.parse(r.request().postData() ?? '{}'); } catch { /* none */ } return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sampleAnswer(new URL(r.request().url()).pathname.split('/').pop(), b, true) ?? null) }); });
  await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
  const app = await ctx.newPage(); await app.goto(base + '/slates', { waitUntil: 'load' }); await app.waitForTimeout(2500);
  const grab = async (page: Page, sel: string, file: string) => { const b = await page.evaluate(`(s => { const r = [...document.querySelectorAll(s)].slice(0, 6).map(e => e.getBoundingClientRect()); const x = Math.min(...r.map(q => q.left)), y = Math.min(...r.map(q => q.top)); return { x: x - 4, y: y - 4, width: Math.max(...r.map(q => q.right)) - x + 8, height: Math.max(...r.map(q => q.bottom)) - y + 8 }; })(${JSON.stringify(sel)})`) as { x: number; y: number; width: number; height: number }; await page.screenshot({ path: file, clip: b, fullPage: true }); return await page.evaluate(`${PARTS}(${JSON.stringify(sel)})`) as Part[]; };
  const shots: Record<string, Part[]> = {}, tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'card-'));
  for (const [scope, tab] of [['allday', 'All Day'], ['midday', '☀️ Midday']] as const) { await app.getByText(tab, { exact: false }).first().click(); await app.waitForTimeout(900); await app.getByText('Grid', { exact: true }).first().click(); await app.waitForTimeout(700); shots[scope] = await grab(app, '[data-slate-card]', path.join(tmp, scope + '.png')); }
  const six = { allday: of('allday'), midday: of('midday'), evening: of('evening') }, ns = (x: Scored[]) => x.map(s => s.n);
  const c = sampleCtx({ today: { numbers: ns(six.allday), graded: false }, three: { allday: ns(six.allday), midday: ns(six.midday), evening: ns(six.evening) }, middayToday: ns(six.midday), scores: { ...six, cover: six.allday } });
  const anchor = fs.readFileSync(path.join(__dirname, '..', 'site', 'assets', 'anchor.jpg'));
  const uri = (f: string) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`; let bad = 0;
  for (const scheme of ['light', 'dark'] as const) {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    await mctx.route('**/*', r => (r.request().url().endsWith('/anchor.jpg') ? r.fulfill({ body: anchor, contentType: 'image/jpeg' }) : r.request().url().startsWith('data:') || r.request().url() === 'about:blank' ? r.continue() : r.abort()));
    for (const id of ['L1', 'F1', 'P1', 'R1', 'R2'] as MailId[]) {
      const page = await mctx.newPage(); await page.setContent(buildMail(id, c).html); const f = path.join(tmp, `${id}.png`), mail = await grab(page, '.card', f);
      const side = await mctx.newPage(); await side.setViewportSize({ width: 800, height: 600 });
      await side.setContent(`<body style="margin:0;background:#888;font:700 14px sans-serif"><div style="display:flex;gap:12px;padding:8px;width:784px"><div style="width:386px">App, Slates Grid<br><img style="width:100%" src="${uri(path.join(tmp, 'allday.png'))}"></div><div style="width:386px">Email ${id}, ${scheme}<br><img style="width:100%" src="${uri(f)}"></div></div>`);
      await side.locator('div').first().screenshot({ path: path.join(out, `${id}_${scheme}.png`) });
      if (scheme === 'dark' && id === 'F1') { const a = shots.allday; console.log(`card: app ${a[0].w}x${a[0].h} radius ${a[0].radius}, email ${mail[0].w}x${mail[0].h} radius ${mail[0].radius}`); console.log('app  ', a[0].words.join(' | ')); console.log('email', mail[0].words.join(' | '));
        // The app paints see-through colours over its card; the email paints the same colour solid.
        const flat = (p: Part) => p.words.map(w => w.replace(/rgba\(([^)]*)\)/, (_, v: string) => { const [r, g, b, al] = v.split(',').map(Number), o = [1, 3, 5].map(k => parseInt(CARD_FILL.slice(k, k + 2), 16)); return `rgb(${[r, g, b].map((q, k) => Math.round(q * al + o[k] * (1 - al))).join(', ')})`; }));
        for (let i = 0; i < 6; i++) { const x = flat(a[i]), y = flat(mail[i]); if (x.length !== y.length || x.some((w, k) => w !== y[k])) { bad++; console.log(`card ${i + 1} differs:`, x.filter((w, k) => w !== y[k]).join(' | '), '/', y.filter((w, k) => w !== x[k]).join(' | ')); } }
      }
      { const hs = new Set(mail.map(m => m.h)); if (hs.size > 1) { bad++; console.log(`${id}: cards of unequal height ${[...hs].join(', ')}`); } }
      await page.close(); await side.close();
    }
    await mctx.close();
  }
  await browser.close(); server.close(); console.log(bad ? `${bad} to look at` : 'ok'); process.exit(bad ? 1 : 0);
})();
