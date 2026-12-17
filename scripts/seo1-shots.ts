/**
 * SEO-1 pictures at 390, from SAMPLE rows: no sign-in, no server, nothing leaves this machine.
 *   SITE_TURNSTILE_SITE_KEY=sample npx tsx scripts/seo1-shots.ts <out> [open|closed] [buttons]
 * `buttons`: home, /pro/ and one state page instead, each at its main button, 390 and 1280.
 * The whole site is written to a folder first, files and all, so a picture shows what the site ships (FIX-1: an earlier
 * run took pages without their files and the logo was missing). Fails if any image on a page does not load.
 */
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { chromium } from 'playwright';
import { maxFor } from '../lib/resultGuard';
import { buildSite, writeSite } from '../site/build';
import { STREAMS } from '../site/streams';

const [out, window = 'open', set] = process.argv.slice(2);
if (!out) { console.error('usage: seo1-shots.ts <out> [open|closed]'); process.exit(1); }
const BUTTONS = set === 'buttons';
const PAGES: [string, string][] = BUTTONS ? [['home', '/'], ['pro', '/pro/'], ['nc', '/north-carolina/']] : [['numbers_today', '/pick-3-numbers-today/'], ['all_states', '/all-states-lottery-results/'], ['3_digit', '/3-digit-lottery/'], ['win3', '/win-3-today/'], ['nc', '/north-carolina/'], ['ga', '/georgia/'], ['ny', '/new-york/']];
const TYPES: Record<string, string> = { '.html': 'text/html', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seo1-site-'));
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), 'utf8'));
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  raw.results = STREAMS.flatMap(s => Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10))
    .flatMap(date => s.sessions.flatMap(session => Array.from({ length: maxFor(s.code, session) }, (_, n) => ({ jurisdiction: s.code, game: s.game, date_et: date, session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n + 1 })))));
  raw.streams = STREAMS.map(s => ({ jurisdiction: s.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
  const fixtures = path.join(dir, 'f.json'); fs.writeFileSync(fixtures, JSON.stringify(raw));
  const now = new Date('2026-12-13T17:00:00Z');
  const built = buildSite({ now, fixtures, proWeek: { open: window === 'open', ends_at: null } });
  if (built.findings.length) { console.error(built.findings); process.exit(1); }
  const site = path.join(dir, 'site'); writeSite(built, site);
  const srv = http.createServer((q, r) => { let f = path.join(site, decodeURIComponent((q.url ?? '/').split('?')[0])); if (fs.existsSync(path.join(f, 'index.html'))) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise<void>(ok => srv.listen(0, ok)); const base = `http://localhost:${(srv.address() as { port: number }).port}`;
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); let bad = 0;
  for (const w of BUTTONS ? [390, 1280] : [390, 320]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: w === 390 ? 1.5 : 1 });
    await ctx.clock.setFixedTime(now);
    await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
    const page = await ctx.newPage();
    for (const [name, p] of PAGES) {
      await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(400);
      const m = await page.evaluate(() => ({ broken: [...document.images].filter(i => !i.naturalWidth).map(i => i.src), logo: document.querySelector<HTMLImageElement>('header.top img')?.naturalWidth ?? 0, wide: document.documentElement.scrollWidth - innerWidth }));
      const ok = !m.broken.length && m.logo > 0 && m.wide <= 0; if (!ok) bad += 1;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${w} ${p} logo ${m.logo}px, broken ${m.broken.length}, over the edge ${m.wide}px`);
      if (BUTTONS) {
        const btn = page.locator('.btn:visible', { hasText: 'Get 7 days of Pro free' }).first();
        if (await btn.count()) { await btn.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
          const row = await btn.evaluate(e => [Math.round(e.getBoundingClientRect().width), Math.round(e.parentElement!.getBoundingClientRect().width)]); console.log(`     button ${row[0]} of ${row[1]}px`); }
        await page.screenshot({ path: path.join(out, `${name}_button_${w}.png`) });
        continue;
      }
      if (w !== 390) continue;
      await page.screenshot({ path: path.join(out, `${name}_first_390.png`) });
      await page.evaluate(() => document.querySelector('.sdoor')?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
      if (await page.locator('.sdoor').count()) await page.screenshot({ path: path.join(out, `${name}_door_390.png`) });
    }
  }
  await b.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})();
