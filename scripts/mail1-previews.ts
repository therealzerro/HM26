/**
 * MAIL-1 previews: every email at 390 wide, light and dark, from the sample context (made-up rows). Sends nothing.
 *   npx tsx scripts/mail1-previews.ts [out-dir]      default docs/mail1
 */
import { chromium } from 'playwright';
import { faint } from './mail-contrast';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { MAIL1, buildMail } from '../lib/mail1';
import { sampleCtx } from './mail1-sample';

(async () => {
  const out = process.argv[2] ?? join(__dirname, '..', 'docs', 'mail1');
  mkdirSync(out, { recursive: true });
  const anchor = readFileSync(join(__dirname, '..', 'site', 'assets', 'anchor.jpg'));
  const browser = await chromium.launch();
  let n = 0;
  for (const scheme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    await ctx.route('**/*', r => (r.request().url().endsWith('/anchor.jpg') ? r.fulfill({ body: anchor, contentType: 'image/jpeg' }) : r.request().url().startsWith('data:') || r.request().url() === 'about:blank' ? r.continue() : r.abort()));
    for (const d of MAIL1) {
      const m = buildMail(d.id, sampleCtx());
      const page = await ctx.newPage();
      await page.setContent(m.html, { waitUntil: 'load' });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) throw new Error(`${d.id} ${scheme}: ${over}px wider than 390`);
      const dim = await faint(page); if (dim.length) throw new Error(`${d.id} ${scheme}: hard to read: ${[...new Set(dim)].join('; ')}`);
      await page.screenshot({ path: join(out, `${d.id}_${scheme}_390.png`), fullPage: true });
      await page.close(); n++;
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`MAIL-1 previews: ${n} pictures in ${out}, no overflow at 390`);
})().catch(e => { console.error(String(e)); process.exit(1); });
