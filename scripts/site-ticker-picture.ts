/**
 * WEB-2 section 3 (j): a PICTURE of the site welcome page with a ticker strip under the headline, for Ledger. Nothing is built into the site.
 * Lines come only from the straight-match rows the page itself holds (run `npm run site:sample` first: fixture rows), plus the next-board line.
 *   npx tsx scripts/site-ticker-picture.ts <out-dir>
 */
import { chromium } from 'playwright';
import { FREE_TIME } from '../constants/openTimes';
import http from 'http'; import fs from 'fs'; import path from 'path';
const dir = path.resolve('site/dist'), out = process.argv[2];
const srv = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent((q.url ?? '/').split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) f = f + '.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.css') ? 'text/css' : f.endsWith('.svg') ? 'image/svg+xml' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise<void>(r => srv.listen(0, r)); const port = (srv.address() as { port: number }).port;
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
    await p.route(u => u.hostname !== 'localhost', r => r.abort());
    await p.goto(`http://localhost:${port}/`, { waitUntil: 'load' }); await p.waitForTimeout(600);
    // plain JavaScript in a string, so the bundler adds no helper names inside the page
    await p.evaluate(`(function () {
      var rows = Array.prototype.slice.call(document.querySelectorAll('details.pm summary')).map(function (s) {
        var n = s.querySelector('.pn'), b = s.querySelector('.pw b');
        return { n: n ? n.textContent : '', where: b ? b.textContent : '' };
      });
      function line(lead, text, gold) {
        return '<a href="#" style="display:inline-flex;align-items:center;gap:8px;padding:0 18px;height:44px;white-space:nowrap;text-decoration:none;color:inherit"><b style="color:' + (gold ? '#FFD23F' : '#B9A7FF') + ';letter-spacing:.08em;font-size:12px">' + lead + '</b><span style="font-weight:700;font-size:14px">' + text + '</span></a>';
      }
      var items = rows.slice(0, 4).map(function (r) { return line('&#9733; STRAIGHT MATCH', r.where + ' &middot; ' + r.n, true); })
        .concat([line('NEXT', 'Tomorrow&rsquo;s board opens to Free ${FREE_TIME.allday} Eastern', false)])
        .join('<span aria-hidden="true" style="opacity:.35">&middot;</span>');
      var strip = document.createElement('div');
      strip.setAttribute('aria-label', 'Latest from the record');
      strip.style.cssText = 'margin:14px 0 18px;border:1px solid rgba(255,255,255,.14);border-radius:12px;overflow:hidden;background:rgba(255,255,255,.04)';
      strip.innerHTML = '<div style="display:flex;width:max-content">' + items + '</div>';
      document.querySelector('h1').insertAdjacentElement('afterend', strip);
    })()`);
    await p.screenshot({ path: `${out}/site_welcome_ticker_${w}.png` });
    console.log('shot', w); await p.close();
  }
  await b.close(); srv.close();
})();
