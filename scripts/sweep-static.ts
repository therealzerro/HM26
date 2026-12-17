/**
 * SWEEP-1: walks every page of a built static folder (site or join page) in a real browser, at 390 and 1280.
 *   npx tsx scripts/sweep-static.ts <built-dir>        (WK=1 = Safari's engine)
 * Per page: page errors, console errors, requests that fail or leave the folder, sideways scroll, a button under 44 px,
 * more than one filled gold button in view of each other, text cut off. Over all files: every inside link and #anchor resolves.
 * Words: "40+", a clock time said of a past board, "hours before". Prints one line per finding and a JSON count; exit 1 on any.
 */
import fs from 'fs';
import path from 'path';
import { chromium, webkit } from 'playwright';

const dir = process.argv[2]; if (!dir) { console.error('usage: sweep-static.ts <built-dir>'); process.exit(1); }
const files: string[] = []; (function walk(d: string) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(path.relative(dir, p)); } })(dir);
const pages = files.filter(f => f.endsWith('.html')), found: string[] = [], say = (s: string) => { found.push(s); console.log('✗ ' + s); };
const urlOf = (f: string) => '/' + f.replace(/index\.html$/, '');
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', json: 'application/json', woff2: 'font/woff2', xml: 'application/xml', txt: 'text/plain' };
const resolve = (p: string) => { const c = decodeURIComponent(p).replace(/^\//, ''); return [c, c.replace(/\/?$/, '/index.html'), c + '.html', c === '' ? 'index.html' : c].find(x => files.includes(x)); };

// 1. links and anchors, over every file
for (const f of pages) {
  const html = fs.readFileSync(path.join(dir, f), 'utf8'), ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const h = m[1].replace(/&amp;/g, '&'); if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(h)) continue;
    const [p, hash] = h.split('#'), bare = p.split('?')[0];
    if (bare === '' ) { if (hash && !ids.has(hash)) say(`${f}: #${hash} is not on the page`); continue; }
    const abs = bare.startsWith('/') ? bare : path.posix.join('/', path.posix.dirname(f), bare);
    if (!resolve(abs) && !process.argv.includes('--partial')) say(`${f}: link ${h} leads nowhere`);   // --partial: a sample build holds only some pages
  }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
  for (const [re, what] of [[/\b40\+/, '"40+"'], [/hours before/i, '"hours before"'], [/(posted to Pro|Pro saw it|have had [^.]{0,40} since|Open to Pro since)[^.]{0,40}8:30/i, 'a clock time said of a past board']] as const) { const m = re.exec(text); if (m) say(`${f}: ${what}: "${text.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' ')}"`); }
}

(async () => {
  const b = await (process.env.WK ? webkit : chromium).launch(); let n = 0;
  for (const w of [390, 1280]) for (const f of pages) {
    const c = await b.newContext({ viewport: { width: w, height: 844 } }); await c.addInitScript('globalThis.__name = function (f) { return f; }');   // tsx names inner functions
    const p = await c.newPage(), at = `${urlOf(f)} @${w}`;
    p.on('pageerror', e => say(`${at}: page error: ${e.message.slice(0, 140)}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|blocked by client|access control checks|due to access control|Load failed/i.test(m.text())) say(`${at}: console error: ${m.text().slice(0, 140)}`); });
    await p.route('**/*', q => { const u = new URL(q.request().url());
      if (u.hostname !== 'sweep.test') return q.abort();   // outside requests (tag, widget, video cover) are not this check's
      const hit = resolve(u.pathname); if (!hit) { if (!/favicon\.ico$/.test(u.pathname)) say(`${at}: asks for ${u.pathname}, which is not in the build`); return q.fulfill({ status: 404, body: '' }); }
      return q.fulfill({ body: fs.readFileSync(path.join(dir, hit)), contentType: TYPES[hit.split('.').pop()!] ?? 'application/octet-stream' }); });
    await p.goto('https://sweep.test' + urlOf(f), { waitUntil: 'load' }); await p.waitForTimeout(250); n++;
    const m = await p.evaluate(() => {
      const seen = (e: HTMLElement) => !!e.offsetHeight && getComputedStyle(e).visibility !== 'hidden';
      const all = [...document.querySelectorAll<HTMLElement>('a,button,input,select,summary')].filter(seen);
      const btn = all.filter(e => e.matches('button,.btn,input[type=submit],select,summary') || /btn|button/.test(e.className));
      const gold = [...document.querySelectorAll<HTMLElement>('a,button')].filter(seen).filter(e => { const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(getComputedStyle(e).backgroundColor); return !!m && +m[1] > 200 && +m[2] > 150 && +m[3] < 120; });
      const cut = [...document.querySelectorAll<HTMLElement>('h1,h2,h3,p,a,button,li,td,th,span,label')].filter(seen).filter(e => { const s = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && (s.overflowX === 'hidden' || s.textOverflow === 'ellipsis') && s.display !== 'inline' && !e.closest('[class*=tick],[class*=marq],[class*=scroll]'); });
      return { wide: document.documentElement.scrollWidth - innerWidth, small: btn.filter(e => e.offsetHeight < 44).map(e => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30) + ' ' + e.offsetHeight),
        gold: gold.map(e => (e.textContent || '').trim().slice(0, 30)), goldClose: gold.filter(g => { const r = g.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length > 1,   // both on the first screen
        cut: cut.map(e => (e.textContent || '').trim().slice(0, 40)), h1: document.querySelectorAll('h1').length, title: document.title };
    });
    if (m.wide > 1) say(`${at}: sideways scroll by ${m.wide}px`);
    if (m.small.length) say(`${at}: under 44 px: ${[...new Set(m.small)].slice(0, 6).join(' | ')}`);
    if (m.goldClose) say(`${at}: two filled gold buttons on one screen: ${m.gold.join(' | ')}`);
    if (m.cut.length) say(`${at}: text cut off: ${[...new Set(m.cut)].slice(0, 5).join(' | ')}`);
    if (m.h1 !== 1) say(`${at}: ${m.h1} main headings`); if (!m.title) say(`${at}: no title`);
    await c.close();
  }
  await b.close(); console.log(JSON.stringify({ engine: process.env.WK ? 'webkit' : 'chromium', pages: pages.length, loads: n, findings: found.length })); process.exit(found.length ? 1 : 0);
})();
