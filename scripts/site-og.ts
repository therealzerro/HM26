/**
 * SEO-2 C: one share picture per state page, 1200 x 630 PNG: the wordmark, the state and its game name, one plain line.
 * No number, no count, no claim. Drawn here once and committed (site/assets/og/); the build only copies the files, so the
 * publish needs no browser. Run again only when a state or a game name changes:   npx tsx scripts/site-og.ts
 */
import fs from 'fs'; import path from 'path'; import { chromium } from 'playwright';
import { PAGE_ONLY, STREAMS } from '../site/streams';
import { OG_SITE_LINE, ogLine, ogSiteFile } from '../site/og';

const out = path.join(__dirname, '..', 'site', 'assets', 'og');
const font = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'site', 'assets', 'fonts', f)).toString('base64');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const page = (name: string, game: string, line: string) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${font('atkinson-700.woff2')}) format("woff2");font-weight:700}
@font-face{font-family:A;src:url(data:font/woff2;base64,${font('atkinson-400.woff2')}) format("woff2");font-weight:400}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#0A0A0F;font-family:A,system-ui,sans-serif;padding:40px}
.c{width:1120px;height:550px;border-radius:36px;background:#15132f;border:4px solid #2f2a66;padding:56px 64px;display:flex;flex-direction:column;justify-content:space-between}
.w{font-size:44px;font-weight:700;color:#F4F4FA}.w b{color:#FBBF24}
h1{font-size:${name.length + game.length > 26 ? 84 : 104}px;line-height:1.05;font-weight:700;color:#F4F4FA}h1 span{display:block;color:#FBBF24}
p{font-size:${line.length > 46 ? 32 : 40}px;color:#B9B8D3}</style><div class="c"><div class="w">HitMaster <b>ZK6</b></div><h1>${esc(name)}<span>${esc(game)}</span></h1><p>${esc(line)}</p></div>`;
/** The general picture: the old /og.svg, drawn the same way with the site's own type. */
const general = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${font('atkinson-700.woff2')}) format("woff2");font-weight:700}
@font-face{font-family:A;src:url(data:font/woff2;base64,${font('atkinson-400.woff2')}) format("woff2");font-weight:400}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#0A0A0F;font-family:A,system-ui,sans-serif;padding:40px}
.c{width:1120px;height:550px;border-radius:36px;background:#15132f;border:4px solid #2f2a66;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px}
.w{font-size:104px;font-weight:700;color:#F4F4FA}.w b{color:#FBBF24}p{font-size:40px;color:#B9B8D3}</style><div class="c"><div class="w">HitMaster <b>ZK6</b></div><p>${esc(OG_SITE_LINE)}</p></div>`;
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); let n = 0, bytes = 0;
  for (const s of [...STREAMS, ...PAGE_ONLY]) {
    await p.setContent(page(s.name, s.game, ogLine(s))); await p.evaluate(() => (document as any).fonts.ready);
    const over = await p.evaluate(() => { const c = document.querySelector('.c')!; return c.scrollHeight > c.clientHeight || c.scrollWidth > c.clientWidth; });
    if (over) { console.error(`does not fit: ${s.name} ${s.game}`); process.exit(1); }
    const f = path.join(out, `${s.slug}.png`); await p.screenshot({ path: f, type: 'png' }); n++; bytes += fs.statSync(f).size; }
  await p.setContent(general); await p.evaluate(() => (document as any).fonts.ready); await p.screenshot({ path: ogSiteFile(), type: 'png' });
  await b.close(); console.log(`${n} share pictures in ${out}, ${(bytes / 1024).toFixed(0)} KB in all`);
})();
