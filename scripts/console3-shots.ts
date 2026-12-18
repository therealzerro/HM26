/**
 * CONSOLE-3 — pictures and measurements of the redesigned console, SAMPLE build. Usage: tsx scripts/console3-shots.ts <out-dir>. WK=1 runs Safari's engine.
 * Walks every area and section at 390, 820 and 1280 and measures each screen: sideways overflow, tap targets under 44 px, field text under 16 px,
 * the distinct text sizes in use, and whether the page zoomed when a field took focus. Serves console/dist from memory; no network.
 */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { AREAS, type Area } from '../console/areas';
import { COPY as C } from '../console/copy';

const out = process.argv[2]; if (!out) { console.error('usage: console3-shots.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist');
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  mkdirSync(out, { recursive: true });
  const b = await (process.env.WK ? webkit : chromium).launch();
  const rows: Record<string, unknown>[] = []; const faults: string[] = [];
  for (const [w, hgt] of [[390, 844], [820, 1180], [1280, 900]] as const) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: w === 390 ? 2 : 1, hasTouch: w < 1280, isMobile: !process.env.WK ? w < 1280 : undefined });
    await ctx.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
    const page = await ctx.newPage();
    page.on('pageerror', e => faults.push(`${w}: ${e.message}`)); // Safari's engine under this driver logs one refused inline stylesheet per picture: the driver's own, there before this build too. Not the page's.
    page.on('console', m => { if (m.type() === 'error' && !(process.env.WK && m.text().startsWith('Refused to apply a stylesheet'))) faults.push(`${w}: ${m.text()}`); });
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.host !== 'console.test') { faults.push(`${w}: asked for ${u.host}`); return r.abort(); }
      const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
      try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain', headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'" } }); } catch { return r.fulfill({ status: 404, body: '' }); }
    });
    const measure = async (name: string, shot = true) => {
      await page.waitForTimeout(150);
      if (shot) { const file = join(out, `${name}__${w}.png`); await page.screenshot({ path: file, fullPage: true }).catch(() => page.screenshot({ path: file })); }
      // Sent as text: the runner's own wrapping of a named function does not exist inside the page.
      const m = await page.evaluate(`(() => {
        const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const fields = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter(seen);
        const sizes = new Set();
        for (const e of document.querySelectorAll('#app *')) { if (!seen(e)) continue; if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) sizes.add(Math.round(parseFloat(getComputedStyle(e).fontSize))); }
        const bar = document.querySelector('.rail').getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          small: [...document.querySelectorAll('button,input,select,summary')].filter(seen).filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).map(e => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24)),
          tiny: fields.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length, fields: fields.length, sizes: [...sizes].sort((a, c) => a - c).join(' '),
          bar: Math.round(bar.left) + ',' + Math.round(bar.top) + ' ' + Math.round(bar.width) + 'x' + Math.round(bar.height), strips: [...document.querySelectorAll('.seg,nav.areas')].filter(e => e.scrollWidth > e.clientWidth + 1).length };
      })()`) as { overflow: number; small: string[]; tiny: number; fields: number; sizes: string; bar: string; strips: number };
      rows.push({ name, w, ...m });
    };
    const place = (a: Area) => page.getByRole('navigation').getByRole('button', { name: C.areas[a] }).click();
    await page.goto('http://console.test/');
    await page.getByText('Last 14 days, by day of sign-up').waitFor(); await measure('01_today');
    for (const a of Object.keys(AREAS) as Area[]) for (const s of AREAS[a]) {
      if (s === 'today') continue;
      await place(a); if (AREAS[a].length > 1 && s !== AREAS[a][0]) await page.getByRole('tab', { name: new RegExp('^' + C.sections[s]) }).click();
      await page.locator('main').getByText(C.loading, { exact: true }).waitFor({ state: 'detached' }).catch(() => undefined);
      await page.waitForTimeout(250); await measure(`${a}_${s}`);
    }
    // A member's page, with a question open under the actions and one in the boxed last section.
    await place('members'); await page.locator('main button.link').first().click(); await page.getByText(C.people.zone).waitFor(); await measure('02_member_page');
    await page.getByRole('button', { name: C.people.give }).click(); await measure('03_member_ask', w === 390);
    await page.getByRole('button', { name: C.people.del }).click(); await measure('04_member_delete_ask', w === 390);
    // The header box finds a member from another area.
    await place('settings'); await page.getByRole('search').getByRole('searchbox').fill('sample'); await page.getByRole('search').getByRole('button').click();
    await page.getByText(/\d+ found/).first().waitFor(); const landed = await page.locator('h1').textContent();
    // A fast path from Today.
    await place('today'); await page.getByText('Last 14 days, by day of sign-up').waitFor(); await page.locator('.fast button').first().click(); await page.waitForTimeout(300);
    const fastTo = await page.locator('[role=tab][aria-selected=true]').textContent().catch(() => '');
    // Focus on every field of the import screen: the page must not zoom (Safari's engine is the one that would).
    await place('results'); await page.locator('form.import textarea').waitFor();
    let zoom = 1; for (const f of await page.locator('main input:not([type=file]):not([type=checkbox]), main select, main textarea').all()) { await f.focus().catch(() => undefined); zoom = Math.max(zoom, await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1)); }
    rows.push({ name: 'checks', w, searchLandsOn: landed, fastPathLandsOn: fastTo, zoomAfterFocus: zoom });
    await ctx.close();
  }
  await b.close();
  writeFileSync(join(out, `measure${process.env.WK ? '_webkit' : ''}.json`), JSON.stringify({ faults, rows }, null, 1));
  const bad = rows.filter(r => r.name !== 'checks' && (Number(r.overflow) > 0 || (r.small as string[]).length || Number(r.tiny) > 0 || Number(r.strips) > 0));
  console.log(`${rows.length} rows, ${bad.length} with a finding, ${faults.length} page faults`);
  for (const r of bad) console.log(JSON.stringify(r));
  for (const r of rows.filter(x => x.name === 'checks')) console.log(JSON.stringify(r));
  console.log('text sizes in use:', [...new Set(rows.flatMap(r => String(r.sizes ?? '').split(' ').filter(Boolean)))].sort((a, c) => +a - +c).join(' '));
  for (const f of faults.slice(0, 8)) console.log('FAULT', f);
  process.exit(bad.length || faults.length ? 1 : 0);
})();
