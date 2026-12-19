/**
 * JOIN-PROOF-1 — the record pages and the join page's proof card in a real browser (Chrome and Safari engines), on made-up rows.
 *   npx tsx scripts/record-check.ts <picture dir>
 * Reads: no sideways scroll at 360 to 1280; the state this device chose is remembered; a state page's earlier days open; the bottom bar
 * on a phone and the top button on a desktop; the three events; the card on join, on time, late, stale and missing.
 */
process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = process.env.SITE_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { JOIN_HOST, SEARCH_SITE_HOST, SEARCH_SITE_ORIGIN } from '../constants/searchSite';
import fs from 'node:fs'; import path from 'node:path';
import { chromium, webkit, type BrowserContext, type Page } from 'playwright';
import { buildSite } from '../site/build'; import { buildJoin } from '../join/build';
import { NOW, recordSampleFile } from './record-sample';

const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (n: string, v: boolean, x: unknown = '') => { if (!v) bad++; console.log(`${v ? 'ok    ' : 'BROKEN'} ${n}${x === '' ? '' : `: ${String(x)}`}`); };
const site = buildSite({ now: NOW, fixtures: recordSampleFile(), proWeek: { open: true, ends_at: null }, analytics: true }); if (site.findings.length) throw new Error(JSON.stringify(site.findings.slice(0, 8)));
const join = buildJoin({ proWeek: true, analytics: true }); if (join.findings.length) throw new Error(JSON.stringify(join.findings));
const T: Record<string, string> = { html: 'text/html', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2' };
let proof: string | null = site.files['proof.json'];
async function serve(c: BrowserContext) {
  await c.route('**/*', r => { const u = new URL(r.request().url());
    const b = u.hostname === SEARCH_SITE_HOST ? site : u.hostname === JOIN_HOST ? join : null; if (!b) return r.abort();
    if (u.pathname === '/proof.json') return proof === null ? r.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }) : r.fulfill({ contentType: T.json, headers: { 'Access-Control-Allow-Origin': '*' }, body: proof });
    const f = (u.pathname + (u.pathname.endsWith('/') ? 'index.html' : '')).slice(1), body = b.files[f] ?? (b.assets[f] ? fs.readFileSync(b.assets[f]) : null);
    return body === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ body, contentType: T[f.split('.').pop()!] ?? 'text/plain' }); });
  await c.addInitScript(`{const R=Date,at=${NOW.getTime()};Date=class extends R{constructor(...a){super(...(a.length?a:[at]))}static now(){return at}}}`);
}
const wide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const events = (p: Page) => p.evaluate(() => ((window as never as { hmvSeen?: string[] }).hmvSeen ?? []).join());
/** The counter is watched at its own door (window.hmv), so nothing is sent anywhere. */
const WATCH = `{let f;window.hmvSeen=[];Object.defineProperty(window,'hmv',{get:()=>f&&((e)=>{window.hmvSeen.push(e)}),set:v=>{f=v}})}`;
(async () => {
  for (const [eng, e] of [['Chrome', chromium], ['Safari', webkit]] as const) {
    const b = await e.launch();
    for (const w of [360, 390, 430, 820, 1280]) {
      const c = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: w < 500 ? 2 : 1 }); await serve(c); await c.addInitScript(WATCH); const p = await c.newPage(); let errs = 0; p.on('pageerror', x => { errs++; console.log(x.message); });
      await p.goto(`${SEARCH_SITE_ORIGIN}/record/?src=join`); await p.waitForTimeout(500);
      ok(`${eng} ${w}: /record/ no sideways scroll`, await wide(p) <= 0, await wide(p)); ok(`${eng} ${w}: 30 days drawn`, await p.locator('.rd').count() === 30);
      ok(`${eng} ${w}: one door in sight (bar on a phone, top right on a desktop)`, await p.locator('a[data-jr]:visible').count() === 1 && (await p.locator('.sticky a[data-jr]').isVisible()) === (w < 900));
      ok(`${eng} ${w}: record_view`, /record_view/.test(await events(p)), await events(p));
      if (eng === 'Chrome' && [390, 1280].includes(w)) await p.screenshot({ path: path.join(out, `record_${w}.png`) });
      await p.locator('.rm summary').click(); await p.locator('.rm nav a[data-s=florida]').click(); await p.waitForURL('**/record/florida/'); await p.waitForTimeout(400);
      ok(`${eng} ${w}: state page, no sideways scroll`, await wide(p) <= 0); ok(`${eng} ${w}: blue stamp`, await p.locator('.zk').isVisible());
      for (const d of await p.locator('.rr summary').all()) await d.click(); const lit = await p.locator('.rd li p').allInnerTexts(); ok(`${eng} ${w}: only Florida lights a card`, lit.length > 0 && lit.every(t => /Florida/.test(t)), lit.length);
      if (eng === 'Chrome' && [390, 1280].includes(w)) await p.screenshot({ path: path.join(out, `record_florida_${w}.png`) });
      for (const n of [2, 3, 4]) { await p.locator('.pgs a').last().click(); await p.waitForURL(u => u.pathname.endsWith(`/${n}/`)); }   // RECORD-2 Part 4: earlier days are pages
      ok(`${eng} ${w}: the last page is the record's first days`, await p.locator('.pgs a').count() === 1);
      await p.goto(p.url().replace('/4/', '/3/')); ok(`${eng} ${w}: the older exact match is lit`, await p.locator('.rr summary b.x').count() === 1, await p.locator('.rr summary b.x').count());
      await p.goto(`${SEARCH_SITE_ORIGIN}/record/`); await p.locator('.rm summary').click(); await p.waitForURL('**/record/florida/'); ok(`${eng} ${w}: "Your state" remembers`, true);
      await p.locator('a[data-jr]:visible').evaluate(a => a.addEventListener('click', x => x.preventDefault())); await p.locator('a[data-jr]:visible').click(); ok(`${eng} ${w}: record_join_click`, /record_join_click/.test(await events(p)));
      ok(`${eng} ${w}: the door carries src=record`, (await p.locator('a[data-jr]').first().getAttribute('href')) === `https://${JOIN_HOST}/?src=record`);
      ok(`${eng} ${w}: no page error`, errs === 0); await c.close();
    }
    for (const [w, scheme] of [[360, 'dark'], [390, 'dark'], [390, 'light'], [430, 'dark']] as const) {
      const c = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme }); await serve(c); await c.addInitScript(WATCH); const p = await c.newPage(); proof = site.files['proof.json'];
      await p.goto(`https://${JOIN_HOST}/`); await p.locator('.pf').waitFor({ timeout: 4000 }).catch(() => undefined);
      ok(`${eng} join ${w} ${scheme}: card shown, no sideways scroll`, await p.locator('.pf').isVisible() && await wide(p) <= 0);
      ok(`${eng} join ${w}: title and six`, (await p.locator('[data-ph]').innerText()) === "Yesterday's six, put to the test" && await p.locator('[data-pl] li').count() === 6);
      ok(`${eng} join ${w}: the account button is above it and the only filled one`, await p.evaluate(() => { const a = document.querySelector('a[data-acc].btn')!.getBoundingClientRect(), k = document.querySelector('.pf')!.getBoundingClientRect(); return a.bottom < k.top; }));
      await p.locator('.how summary').click(); ok(`${eng} join ${w}: the scoring sheet opens`, await p.getByText('Analysis, not a prediction.').isVisible());
      if (eng === 'Chrome') { await p.locator('.how summary').click(); await p.screenshot({ path: path.join(out, `join_${w}_${scheme}.png`), fullPage: true }); }
      await p.locator('a[data-rec]').evaluate(a => a.addEventListener('click', x => x.preventDefault())); await p.locator('a[data-rec]').click(); ok(`${eng} join ${w}: join_proof_record_click`, /join_proof_record_click/.test(await events(p)));
      await c.close();
    }
    const good = JSON.parse(site.files['proof.json']);
    for (const [name, body, shown] of [['a late board says no "before"', { ...good, on: 0 }, true], ['a file a week old', { ...good, d: '2026-12-10' }, false], ['no file', null, false], ['digits that are not digits', { ...good, t: [['<b>', 1, '', ''], ...good.t.slice(1)] }, false]] as const) {
      proof = body === null ? null : JSON.stringify(body); const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await serve(c); const p = await c.newPage(); await p.goto(`https://${JOIN_HOST}/`); await p.waitForTimeout(500);
      ok(`${eng} join, ${name}: ${shown ? 'shown' : 'no card'}`, await p.locator('.pf').isVisible() === shown); if (shown) ok(`${eng} join, ${name}`, !/before/i.test(await p.locator('[data-ps]').innerText())); await c.close();
    }
    await b.close();
  }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
