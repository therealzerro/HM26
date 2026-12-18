/**
 * WEBAPP-UI-1 note 1 (Ledger 12/18 1:00 AM) — the Slates tab at phone widths, SAMPLE rows, no sign-in, no server.
 *   bash scripts/build-member-web.sh <built-dir> && npx tsx scripts/slates-shots.ts <built-dir> <out-dir>      WK=1 runs Safari's engine
 * Pictures at 360, 390 and 430, Grid and List, each board: today's board before its draws, and a graded board (the one held overnight).
 * Every number on every card is MEASURED: the ink of its digits must sit inside its own box and inside the card, and nothing may cover it.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { chromium, webkit } from 'playwright';
import { sampleAnswer, today } from './member-sample';

const [dir, out] = process.argv.slice(2); if (!dir || !out) { console.error('usage: slates-shots.ts <built-dir> <out-dir>'); process.exit(1); }
// The sample rows are made for one state at a time: SAMPLE_HELD=1 gives the graded board held overnight (run the script once each way).
const STATES = (process.env.SAMPLE_HELD ? ['graded'] : ['before']) as ('before' | 'graded')[];
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]); let f = path.join(dir, p);
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
// Sent as text: the runner's wrapping of a named function does not exist inside the page.
const MEASURE = `(() => {
  const ink = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  const out = [];
  for (const el of document.querySelectorAll('[data-slate-digits]')) {
    const box = el.getBoundingClientRect(); if (!box.width) continue;
    const card = el.closest('[data-slate-card]') || el.parentElement, cb = card.getBoundingClientRect(), i = ink(el);
    const cs = getComputedStyle(el);
    const cut = i.right > box.right + 0.5 || i.left < box.left - 0.5 || i.right > cb.right || i.left < cb.left || el.scrollWidth > el.clientWidth + 1;
    let covered = false;
    for (const x of [0.15, 0.5, 0.85]) { const px = i.left + i.width * x, py = i.top + i.height / 2; if (py < 0 || py > innerHeight) continue; const top = document.elementFromPoint(px, py); if (top && !el.contains(top) && !top.contains(el) && top.closest('[data-slate-card]')) covered = true; }
    out.push({ text: el.textContent, size: Math.round(parseFloat(cs.fontSize)), w: Math.round(i.width), box: Math.round(box.width), cut, covered });
  }
  // No stamp may touch a digit or a label of any card (Ledger 12/18 7:15 AM), nor leave its own card.
  let touch = [];
  for (const st of document.querySelectorAll('[data-slate-stamp]')) {
    const a = st.getBoundingClientRect(), card = st.closest('[data-slate-card]'), cb = card.getBoundingClientRect(); if (!a.width) continue;
    if (a.left < cb.left || a.right > cb.right || a.top < cb.top || a.bottom > cb.bottom) touch.push('outside its card');
    for (const t of document.querySelectorAll('[data-slate-card] *')) { if (st.contains(t) || t.children.length || !t.textContent.trim()) continue; const b = ink(t); if (b.width && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) touch.push(t.textContent.trim().slice(0, 20)); }
  }
  return { matchStamps: document.querySelectorAll('[data-slate-stamp]').length, touch, cards: out, stamps: [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /^NO MATCH$/.test(e.textContent.trim())).length, over: document.documentElement.scrollWidth - innerWidth };
})()`;
(async () => {
  await new Promise<void>(r => server.listen(0, r)); fs.mkdirSync(out, { recursive: true });
  const base = `http://localhost:${(server.address() as { port: number }).port}`, wk = !!process.env.WK, browser = await (wk ? webkit : chromium).launch();
  const rows: Record<string, unknown>[] = []; let bad = 0;
  for (const w of (process.env.WIDTHS ? process.env.WIDTHS.split(',').map(Number) : [360, 390, 430])) for (const tall of (process.env.HEIGHTS ?? '844').split(',').map(Number)) for (const state of STATES) for (const view of ['Grid', 'List'] as const) for (const [scope, tab] of [['midday', '☀️ Midday'], ['evening', '🌙 Evening'], ['allday', 'All Day']] as const) {
    const ctx = await browser.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: 2, hasTouch: true, ...(wk ? {} : { isMobile: true }), colorScheme: 'dark' });
    // before: 7:55 AM Eastern, boards posted, no draw yet. graded: 12:40 AM, yesterday's board held and graded.
    await ctx.clock.install({ time: new Date(today + (state === 'graded' ? 'T05:40:00Z' : 'T12:55:00Z')) });
    await ctx.addInitScript(() => { try { localStorage.setItem('hm:theme-mode', 'dark'); localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'sample', refresh_token: 'sample', expires_at: Math.floor(Date.now() / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'sample@example.com' })); } catch { /* blank page */ } });
    await ctx.route(u => u.hostname.endsWith('supabase.co'), r => { const body = (() => { try { return JSON.parse(r.request().postData() ?? '{}'); } catch { return {}; } })(); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sampleAnswer(new URL(r.request().url()).pathname.split('/').pop(), body, true) ?? null) }); });
    await ctx.route(u => u.hostname !== 'localhost' && !u.hostname.endsWith('supabase.co'), r => r.abort());
    const p = await ctx.newPage(), errs: string[] = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await p.goto(base + '/slates', { waitUntil: 'load' }); await p.waitForTimeout(2500);
    await p.getByText(tab, { exact: false }).first().click().catch(e => errs.push('scope: ' + String(e).slice(0, 80))); await p.waitForTimeout(900);
    await p.getByText(view, { exact: true }).first().click().catch(e => errs.push('view: ' + String(e).slice(0, 80))); await p.waitForTimeout(900);
    const name = `${state}_${scope}_${view.toLowerCase()}__${w}${tall === 844 ? '' : 'x' + tall}${wk ? '__webkit' : ''}`;
    await p.screenshot({ path: path.join(out, name + '.png') });
    const m = await p.evaluate(MEASURE) as { cards: { text: string; size: number; w: number; box: number; cut: boolean; covered: boolean }[]; matchStamps: number; touch: string[]; stamps: number; over: number };
    const cut = m.cards.filter(c => c.cut).length, covered = m.cards.filter(c => c.covered).length;
    const ok = !errs.length && m.cards.length >= 1 && !cut && !covered && m.over <= 0 && m.stamps === 0 && !m.touch.length;
    if (!ok) bad++;
    rows.push({ name, numbers: m.cards.length, cut, covered, stamps: m.stamps, matchStamps: m.matchStamps, touch: m.touch, overflow: m.over, size: [...new Set(m.cards.map(c => c.size))].join('/'), errs });
    console.log(`${ok ? '✓' : '✗'} ${name}: ${m.cards.length} numbers, ${cut} cut, ${covered} covered, ${m.matchStamps} match stamps touching ${m.touch.length ? m.touch.join(',') : 'nothing'}, ${m.stamps} NO MATCH stamps, size ${[...new Set(m.cards.map(c => c.size))].join('/')} ${errs.join(' | ')}`);
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, `measure_${STATES[0]}${wk ? '_webkit' : ''}.json`), JSON.stringify(rows, null, 1));
  await browser.close(); server.close(); console.log(bad ? `${bad} of ${rows.length} with a finding` : `ALL ${rows.length} PASS`); process.exit(bad ? 1 : 0);
})();
