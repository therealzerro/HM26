/**
 * The console's Reels page in a browser (the operator, 12/18 10:05 PM): sizes and spacing, the time left, the framed briefs, Save to phone, and
 * the board teaser (L1) on the first copy of today's All-Day Free caption. SAMPLE build from console/dist; no network.
 *   npm run console:build -- --sample && npx tsx scripts/console-reels-check.ts [picture dir]     both engines
 */
import { chromium, webkit, type Page } from 'playwright';
import { mkdirSync, readFileSync } from 'fs'; import { join } from 'path';
import { COPY as C } from '../console/copy';
const out = process.argv[2], dist = join(__dirname, '..', 'console', 'dist'); if (out) mkdirSync(out, { recursive: true }); let bad = 0; const R = C.reels;
const ok = (n: string, v: boolean, x: unknown = '') => { if (!v) bad++; console.log(`${v ? 'ok    ' : 'BROKEN'} ${n}${x === '' ? '' : `: ${String(x)}`}`); };
const T: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const shot = async (p: Page, n: string, full = false) => { if (out) await p.screenshot({ path: join(out, n + '.png'), fullPage: full }).catch(() => undefined); };
(async () => { for (const [eng, e] of [['Chrome', chromium], ['Safari', webkit]] as const) { const b = await e.launch();
  for (const w of [360, 390, 430, 820, 1280]) { const touch = w < 1000, c = await b.newContext({ viewport: { width: w, height: 844 }, hasTouch: touch, isMobile: touch, deviceScaleFactor: w < 500 ? 2 : 1 }), p = await c.newPage(); await c.clock.setFixedTime(new Date('2026-12-18T14:05:00Z')); let errs = ''; p.on('pageerror', x => { errs += x.message; });
    await p.addInitScript('globalThis.__name = f => f');   // the runner's own wrapping of named functions
    await p.addInitScript((t: boolean) => { const W = window as never as Record<string, unknown>; W.shared = []; W.refuse = false; W.copied = [];
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x: string) => { (W.copied as string[]).push(x); } } });
      Object.defineProperty(navigator, 'canShare', { value: () => t }); Object.defineProperty(navigator, 'share', { value: async (d: { files: File[]; title?: string; text?: string }) => { if (W.shut) { W.shut = false; throw new DOMException('closed', 'AbortError'); } if (W.refuse) { W.refuse = false; throw new DOMException('late', 'NotAllowedError'); } (W.shared as string[]).push(`${d.files[0].name} ${d.files[0].type} ${d.title ?? ''}${d.text ?? ''}`); } });
      const mm = window.matchMedia.bind(window); window.matchMedia = q => (q === '(pointer:coarse)' ? { matches: t } as MediaQueryList : mm(q)); }, touch);
    await p.route('**/*', r => { const u = new URL(r.request().url()); if (u.host !== 'console.test') return r.abort(); const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: T[f.split('.').pop()!] ?? 'text/plain' }); } catch { return r.fulfill({ status: 404, body: '' }); } });
    const who = `${eng} ${w}`; await p.goto('http://console.test/'); await p.getByRole('navigation').getByRole('button', { name: C.areas.growth }).click(); await p.getByRole('tab', { name: new RegExp('^' + C.sections.reels) }).click(); await p.locator('.reel').first().waitFor(); await p.waitForTimeout(300);
    const m = await p.evaluate(`(() => { const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, q = s => [...document.querySelectorAll(s)].filter(seen), R = e => e.getBoundingClientRect();
      const cut = q('main button,main a.btn,main .out').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
      const wrap = q('.reel-side button,.reel-side .btn,.brief button').filter(e => { const g = document.createRange(); g.selectNodeContents(e); return R(g).height > 30; }).map(e => e.textContent);
      const gaps = q('.reel').map(c => { const k = [...c.querySelector('.reel-side').children].filter(seen); return k.slice(1).map((e, i) => Math.round(R(e).top - R(k[i]).bottom)); }).flat();
      return { wide: document.documentElement.scrollWidth - innerWidth, small: q('main button,main a.btn,main a.out,main summary,main input').filter(e => R(e).height < 44).map(e => e.textContent), cut, wrap: [...new Set(wrap)], gaps: [...new Set(gaps)].sort((a, c) => a - c).join(' '),
        film: Math.round(R(q('.reel video,.reel .nofilm')[0]).width), card: Math.round(R(q('.reel')[0]).width), cols: new Set(q('.reel').map(e => Math.round(R(e).left))).size, sections: q('main section').slice(1).map((s, i) => Math.round(R(s).top - R(q('main section')[i]).bottom)).join(' ') }; })()`) as Record<string, unknown>;
    ok(`${who}: no sideways scroll, every button at least 44 px, no word cut`, m.wide as number <= 0 && !(m.small as []).length && !(m.cut as []).length, JSON.stringify(m)); ok(`${who}: no button needs two lines`, !(m.wrap as []).length, m.wrap);
    ok(`${who}: even gaps in a card`, m.gaps === '8', m.gaps);
    ok(`${who}: both framed briefs, side by side`, await p.locator('.brief img').count() === 2 && await p.evaluate(() => { const [a, z] = [...document.querySelectorAll('.brief')].map(x => x.getBoundingClientRect()); return a.top === z.top && Math.abs(a.width - z.width) < 1; }));
    if (eng === 'Chrome') await shot(p, `reels_${w}`, true);
    if (touch) {
      const other = p.locator('.reel[data-kind=midday_free]'), o = other.getByRole('button', { name: R.save['video/mp4'] }); await o.scrollIntoViewIfNeeded(); await p.waitForTimeout(1100); await p.evaluate(() => { (window as never as { shut: boolean }).shut = true; }); await o.tap(); await p.waitForTimeout(150); ok(`${who}: a closed sheet is never called saved`, await o.isVisible() && await other.locator('.said:not(.mailed)').innerText() === R.saveShut);
      const s = p.locator('.reel[data-kind=allday_free]').getByRole('button', { name: R.save['video/mp4'] }); await s.scrollIntoViewIfNeeded(); await p.waitForTimeout(1100); await s.tap(); await p.waitForTimeout(150);
      const got = () => p.evaluate(() => (window as never as { shared: string[] }).shared); ok(`${who}: Save opens the share sheet with the video alone`, (await got()).join() === 'sample.mp4 video/mp4 ', (await got()).join());
      const card = p.locator('.reel[data-kind=allday_free]'), mark = card.getByRole('button', { name: R.saved }), line = card.locator('.said:not(.mailed)'); ok(`${who}: then the button says Saved, with a line under it`, await mark.isVisible() && await line.innerText() === R.savedLine['video/mp4']); if (eng === 'Chrome' && w === 390 && out) await card.screenshot({ path: join(out, 'saved_390.png') });
      await p.evaluate(() => { (window as never as { refuse: boolean }).refuse = true; }); await mark.tap(); await p.waitForTimeout(150); const again = p.getByRole('button', { name: R.saveReady }); ok(`${who}: a sheet the phone refused is one tap away`, await again.isVisible()); await again.tap(); await p.waitForTimeout(150); ok(`${who}: and then it opens`, (await got()).length === 2); }
    else ok(`${who}: a computer keeps the plain download`, await p.locator('.reel a.btn[download]').count() > 5 && await p.getByRole('button', { name: R.save['video/mp4'] }).count() === 0);
    const pro = p.locator('.reel[data-kind=allday_pro]'), free = p.locator('.reel[data-kind=allday_free]'); await pro.getByRole('button', { name: R.copy }).click(); await p.waitForTimeout(150); ok(`${who}: another reel's caption sends nothing`, !/teaser/i.test(await pro.locator('.mailed').innerText().catch(() => '')));
    await free.getByRole('button', { name: R.copy }).click(); await p.waitForTimeout(200); ok(`${who}: the All-Day Free copy reports the teaser`, (await free.locator('.mailed').innerText()) === R.teaserSent.replace('{n}', '3')); if (eng === 'Chrome' && w === 390) await free.screenshot({ path: join(out ?? '.', 'teaser_390.png') }).catch(() => undefined);
    await p.evaluate(() => scrollTo(0, 0)); await p.getByRole('button', { name: R.run.go }).click(); await p.getByRole('button', { name: R.run.yes }).click(); await p.locator('progress').waitFor(); const line = await p.locator('.totals').first().innerText(); ok(`${who}: the time left is on the screen`, /^About \d+ min left, done around \d+:\d\d\s[AP]M\.$/.test(line), line);
    await p.waitForTimeout(150); if (eng === 'Chrome') await shot(p, `run_${w}`); ok(`${who}: no page error`, !errs, errs); await c.close(); } await b.close(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
