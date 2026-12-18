/**
 * SEO-2: pictures at 390 of two state pages and one draw-part page, from a build with made-up rows for every state.
 * Nothing real is called.   npx tsx scripts/seo2-shots.ts [out-dir]      default docs/seo2
 */
import fs from 'fs'; import os from 'os'; import path from 'path'; import { chromium } from 'playwright';
import { buildSite } from '../site/build'; import { STREAMS } from '../site/streams'; import { maxFor } from '../lib/resultGuard';

const out = process.argv[2] ?? path.join(__dirname, '..', 'docs', 'seo2');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), 'utf8'));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
raw.results = STREAMS.flatMap(st => Array.from({ length: 40 }, (_, i) => st.sessions.flatMap(session => Array.from({ length: maxFor(st.code, session) }, (_x, n) =>
  ({ jurisdiction: st.code, game: st.game, date_et: new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10), session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n + 1 })))).flat());
raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seo2-')), 'f.json'); fs.writeFileSync(f, JSON.stringify(raw));
const site = buildSite({ now: new Date('2026-12-13T17:00:00Z'), fixtures: f });
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png' };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 's.test') return r.abort();
    const page = site.pages.find(p => p.path === u.pathname); if (page) return r.fulfill({ contentType: 'text/html', body: page.html });
    const k = u.pathname.slice(1); if (site.files[k] !== undefined) return r.fulfill({ contentType: TYPES[path.extname(k)] ?? 'text/plain', body: site.files[k] });
    return site.assets[k] ? r.fulfill({ contentType: TYPES[path.extname(k)] ?? 'application/octet-stream', body: fs.readFileSync(site.assets[k]) }) : r.fulfill({ status: 404, body: '' }); });
  let bad = 0;
  for (const [name, at] of [['nc_state', '/north-carolina/'], ['ga_state', '/georgia/'], ['nc_evening', '/north-carolina/evening/'], ['ga_evening', '/georgia/evening/']]) {
    const p = await c.newPage(); const errs: string[] = []; p.on('pageerror', e => errs.push(String(e).slice(0, 100)));
    await p.goto('http://s.test' + at, { waitUntil: 'load' }); await p.waitForTimeout(500);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth); if (wide > 390 || errs.length) bad++;
    await p.screenshot({ path: path.join(out, `${name}_390.png`), fullPage: true });
    const sch = p.locator('#schedule'); if (await sch.count()) { await sch.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -80)); await p.screenshot({ path: path.join(out, `${name}_schedule_390.png`) }); }
    console.log(`${wide > 390 || errs.length ? 'BROKEN' : 'ok    '} ${at}: width ${wide}, page errors ${errs.length}${errs[0] ? ' ' + errs[0] : ''}`); await p.close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
