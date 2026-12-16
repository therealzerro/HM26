/**
 * SITE-FIX-1 (Ledger 2026-12-16 2:57 PM): the site's results tables and bottom bar, measured in a real browser.
 *   npm run check:results-table                      the built site in site/dist
 *   npm run check:results-table -- https://host      a live address
 * Fails if, at 320, 390 or 430 px: a draw's three tiles are on more than one line; its date is not right under them in the
 * same cell; a row's two draws do not line up; rows differ in height; anything runs off the page; or the bar is not one row.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import http from 'http';
import path from 'path';

const ROOT = path.join(__dirname, '..', 'site', 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const PAGES = ['/', '/results/', '/pick-3/', '/cash-3/', '/daily-3/', '/play-3/', '/arizona/', '/district-of-columbia/', '/louisiana/', '/florida/', '/texas/'];

/** Runs in the page. Returns what is wrong, in words. */
function measure(): string[] {
  const bad: string[] = [], r = (e: Element) => e.getBoundingClientRect(), same = (a: number, b: number) => Math.abs(a - b) <= 1;
  if (document.documentElement.scrollWidth > window.innerWidth) bad.push('the page scrolls sideways');
  for (const sig of document.querySelectorAll('table.res .sig')) {
    const t = [...sig.querySelectorAll('b')].map(r);
    if (t.some(x => !same(x.top, t[0].top))) bad.push(`tiles on two lines: ${sig.getAttribute('aria-label')}`);
  }
  for (const table of document.querySelectorAll('table.res.lat')) {
    const rows = [...table.querySelectorAll('tbody tr')], h0 = r(rows[0]).height;
    for (const row of rows) {
      const name = row.querySelector('a')?.textContent ?? '?', cells = [...row.querySelectorAll('td')];
      if (!same(r(row).height, h0)) bad.push(`${name}: row ${r(row).height.toFixed(0)} px, first row ${h0.toFixed(0)}`);
      const tops: number[] = [], sigs = cells.map(c => c.querySelector('.sig')).filter((x): x is Element => !!x).map(r);
      if (sigs.length === 2 && sigs[1].left - sigs[0].right < 12) bad.push(`${name}: Midday and Evening run together`);
      for (const c of cells) {
        const s = c.querySelector('.sig'), d = c.querySelector('.dt'); if (!s) continue;
        tops.push(r(s).top);
        if (!d) { bad.push(`${name}: a draw without its date`); continue; }
        if (r(d).top < r(s).bottom - 1 || r(d).top > r(s).bottom + 8 || !same(r(d).left, r(s).left)) bad.push(`${name}: the date is not right under its tiles`);
        if (r(s).right > r(c).right + 1 || (d as HTMLElement).scrollWidth > c.clientWidth + 1) bad.push(`${name}: a draw runs out of its column`);
      }
      if (tops.length === 2 && !same(tops[0], tops[1])) bad.push(`${name}: Midday and Evening are not on one line`);
      const th = row.querySelector('th')!; if (th.scrollWidth > th.clientWidth + 1) bad.push(`${name}: the name runs into the next column`);
    }
  }
  if (/^\/(results|pick-3|cash-3|daily-3|play-3)\/$/.test(location.pathname) && !document.querySelector('table.res.lat tbody tr')) bad.push('the three-column table is not here');
  const bar = document.querySelector<HTMLElement>('.sticky');
  if (bar) {
    bar.hidden = false;
    const b = [...bar.querySelectorAll('a')].map(r);
    if (b.length !== 2) bad.push(`the bar has ${b.length} doors`);
    else if (!same(b[0].top, b[1].top) || b[1].left < b[0].right || b[1].right > window.innerWidth || b.some(x => x.height < 44 || x.height > 56)) bad.push('the bar is not one row of two buttons');
  }
  return bad;
}

void (async () => {
  let base = process.argv[2]?.replace(/\/$/, ''), srv: http.Server | null = null;
  if (!base) {
    srv = http.createServer((q, a) => {
      let f = path.join(ROOT, decodeURIComponent((q.url ?? '/').split('?')[0])); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { a.statusCode = 404; a.end(); return; }
      a.setHeader('Content-Type', TYPES[path.extname(f)] ?? 'text/plain'); a.end(fs.readFileSync(f));
    }).listen(0);
    await new Promise(ok => srv!.once('listening', ok));
    base = `http://localhost:${(srv.address() as { port: number }).port}`;
  }
  const b = await chromium.launch(); let wrong = 0, seen = 0;
  for (const width of [320, 390, 430]) for (const p of PAGES) {
    const g = await b.newPage({ viewport: { width, height: 844 } });
    await g.addInitScript('globalThis.__name = f => f');   // the TypeScript runner's own helper, absent in the page
    const res = await g.goto(base + p, { waitUntil: 'load' });
    if (res?.status() !== 200) { if (width === 320) console.log(`-    ${p} is not in this build`); await g.close(); continue; }
    await g.evaluate(() => document.fonts.ready.then(() => 0));
    const bad = await g.evaluate(measure); seen++;
    if (bad.length) { wrong++; console.log(`FAIL ${width} ${p}: ${bad.slice(0, 4).join('; ')}${bad.length > 4 ? ` (+${bad.length - 4})` : ''}`); }
    await g.close();
  }
  await b.close(); srv?.close();
  console.log(wrong || !seen ? `check:results-table FAILED on ${wrong} of ${seen}` : `check:results-table OK (${seen} page views at 320, 390 and 430 px)`);
  process.exitCode = wrong || !seen ? 1 : 0;
})().catch(e => { console.error((e as Error).message); process.exit(1); });
