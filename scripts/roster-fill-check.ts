/**
 * ROSTER-MAIL-1: the sign-in page opened from the email, in Chrome's and Safari's engines, on a built copy; every server answer is made up here.
 * Usage: tsx scripts/roster-fill-check.ts <member build dir>. Checks: the box is filled only for a good link, what was typed is kept, and
 * neither the token nor the address is left in the page's address.
 */
import http from 'http'; import fs from 'fs'; import path from 'path'; import { chromium, webkit } from 'playwright';
const dir = process.argv[2]; const T: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent((q.url ?? '/').split('?')[0]); let f = path.join(dir, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, u + '.html')) ? path.join(dir, u + '.html') : path.join(dir, 'index.html'); r.writeHead(200, { 'Content-Type': T[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise<void>(r => srv.listen(0, r)); const base = `http://localhost:${(srv.address() as { port: number }).port}`; const tok = 'R.1z.' + 'a'.repeat(43); let bad = 0;
  for (const eng of [chromium, webkit]) {
    const b = await eng.launch();
    for (const [name, hash, ans, want, typed] of [['good link', '#r=' + tok, 'ann@example.com', 'ann@example.com', ''], ['refused link', '#r=' + tok, null, '', ''], ['no link', '', null, '', ''], ['broken token', '#r=R.bad', 'ann@example.com', '', ''], ['typed first', '#r=' + tok, 'ann@example.com', 'me@typed.com', 'me@typed.com']] as const) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const asked: string[] = [], errs: string[] = []; p.on('pageerror', e => errs.push(e.message));
      await p.route(u => u.hostname !== 'localhost', async r => {
        const q = r.request(); if (!q.url().includes('lead-unsubscribe')) return r.abort();
        asked.push(q.method() + (/%40|@/.test(q.url()) ? ' ADDRESS IN URL' : '')); if (typed) await new Promise(x => setTimeout(x, 4000));
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ email: ans }) });
      });
      await p.goto(base + '/sign-in?src=email&m=R1&mode=signin' + hash);
      if (typed) { await p.waitForTimeout(2500); await p.locator('input').first().fill(typed); }
      await p.waitForTimeout(typed ? 5000 : 4000);
      const v = await p.locator('input').first().inputValue(), url = p.url().replace(base, '');
      const wantAsk = hash.length > 20 ? 'POST' : ''; const ok = v === want && url === '/sign-in?src=email&m=R1&mode=signin' && !errs.length && asked.join() === wantAsk; if (!ok) bad++;
      console.log(ok ? 'ok  ' : 'FAIL', eng.name(), name, '| box:', v || '(empty)', '| asked:', asked.join() || 'none', '| address:', url, errs[0] ?? ''); await ctx.close();
    }
    await b.close();
  }
  srv.close(); console.log(bad ? `FAILED ${bad}` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
