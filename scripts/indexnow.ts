/**
 * CONTENT-LEDGER-1 (Ledger 12/18 11:45 PM): tells the search engines that read IndexNow which pages changed, as the last step of a site publish.
 *   npx tsx scripts/indexnow.ts before <dir>   keep the live sitemaps (run before the upload)
 *   npx tsx scripts/indexnow.ts send <dir>     send the addresses whose date is new or later than in those
 * OFF: the workflow runs it only when the repo variable INDEXNOW_LIVE is 1. That is the operator's. It starts nothing by itself.
 */
import fs from 'fs';
import path from 'path';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { INDEXNOW_KEY as key } from '../constants/indexNow';

const HOST = SEARCH_SITE_HOST, MAX = 10_000;
export function readMap(xml: string): Map<string, string> {
  return new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map(m => [m[1], m[2] ?? '']));
}
/** New, or with a later date. No live copy to compare with (`before` empty) = nothing is sent, never everything. */
export function changed(before: Map<string, string>, after: Map<string, string>): string[] {
  return before.size ? [...after].filter(([u, d]) => !before.has(u) || d > before.get(u)!).map(([u]) => u).filter(u => u.startsWith(`https://${HOST}/`)).slice(0, MAX) : [];
}
const maps = (dir: string) => new Map(fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^sitemap-\w+\.xml$/.test(f)).flatMap(f => [...readMap(fs.readFileSync(path.join(dir, f), 'utf8'))]) : []);

async function main(): Promise<void> {
  const [what, dir] = process.argv.slice(2);
  if (process.env.INDEXNOW_LIVE !== '1' || !dir) { console.log('IndexNow is off.'); return; }
  if (what === 'before') {
    fs.mkdirSync(dir, { recursive: true });
    for (const n of ['pages', 'states', 'dates', 'numbers']) { const r = await fetch(`https://${HOST}/sitemap-${n}.xml`); if (r.ok) fs.writeFileSync(path.join(dir, `sitemap-${n}.xml`), await r.text()); }
    return;
  }
  const urlList = changed(maps(dir), maps(path.join(__dirname, '..', 'site', 'dist')));
  if (!urlList.length) { console.log('IndexNow: no changed page.'); return; }
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList }) });
  console.log(`IndexNow: ${urlList.length} changed pages sent, answer ${r.status}.`);
}
if (require.main === module) main().catch(e => { console.log('IndexNow: not sent.', e instanceof Error ? e.message : ''); });   // never fails a publish
