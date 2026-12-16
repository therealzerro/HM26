/** Pictures of the phone app's Results and Track record from a local web export, on live reads. npx tsx scripts/phone-shots.ts <out-dir> (a server of the export on :8081). Writes nothing anywhere else. */
import { chromium } from 'playwright';
import fs from 'fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const PAGES: [string, string][] = [['results', '/results'], ['all_states', '/results/all'], ['state', '/results/florida'], ['record', '/track-record'], ['record_capture', '/track-record?capture=1']];
void (async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const role of ['free', 'premium']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(r => { localStorage.setItem('user', JSON.stringify({ id: 'default', role: r })); localStorage.setItem('onboarding_complete', 'true'); localStorage.setItem('hm:theme-mode', 'dark'); }, role);
    for (const [name, addr] of PAGES) {
      const p = await ctx.newPage(); const errs: string[] = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
      const t = Date.now(); await p.goto('http://localhost:8081' + addr, { waitUntil: 'networkidle', timeout: 90_000 }); const ms = Date.now() - t; await p.waitForTimeout(1500);
      const text = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
      const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      const word = text.match(/\b(pick ?3|cash ?3|lotter\w*|winn\w*|jackpot|ticket|lucky)\b/i)?.[0];
      if (word) errs.push(`word "${word}"`);
      if (errs.length || wide) bad++;
      console.log(`${errs.length || wide ? '✗' : '✓'} ${role} ${name} ${ms} ms${wide ? ' SIDEWAYS' : ''} ${errs.join(' | ')}${name.startsWith('record') ? ' · ' + (text.match(/(\d+) MATCHES (\d+) STRAIGHT (\d+) ANY ORDER (\S+) DAYS/) ?? ['figures not found: ' + text.slice(0, 200)])[0] : ''}`);
      await p.screenshot({ path: `${out}/${name}__${role}.png` }); await p.close();
    }
    await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
