/**
 * SEO-2 C: what a crawler meets on a build that it should not. Reads a build made here from made-up rows for every state
 * (the same pages the live site has, less the real rows); nothing real is called.
 *   npx tsx scripts/seo-report.ts [out.md]      default docs/seo2/crawl_report.md
 * Exit 1 when a hard finding is there (a sitemap address with no page, two pages with one title, a page nothing links to).
 */
import fs from 'fs'; import os from 'os'; import path from 'path';
import { buildSite } from '../site/build'; import { SITE } from '../site/config'; import { STREAMS } from '../site/streams'; import { maxFor } from '../lib/resultGuard';

export interface CrawlReport { pages: number; indexable: number; inSitemap: number; sitemapNoPage: string[]; indexableNotInSitemap: string[]; noindexInSitemap: string[]; dupTitles: [string, string[]][]; dupDescriptions: [string, string[]][]; longTitles: string[]; longDescriptions: string[]; orphans: string[]; deadLinks: [string, string][]; canonicalOff: string[]; heavy: [string, number][]; noLastmod: number; h1Off: string[] }

export function crawl(site: ReturnType<typeof buildSite>, origin: string = SITE.origin): CrawlReport {
  const pages = site.pages.filter(p => p.path !== '/404.html' && !p.sample), byPath = new Map(pages.map(p => [p.path, p]));
  const idx = pages.filter(p => p.index);
  const locs = Object.entries(site.files).filter(([k]) => /^sitemap-.*\.xml$/.test(k)).flatMap(([, v]) => [...v.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(origin, '')));
  const lastmods = Object.entries(site.files).filter(([k]) => /^sitemap-.*\.xml$/.test(k)).flatMap(([, v]) => v.match(/<url>[\s\S]*?<\/url>/g) ?? []);
  const group = (key: (p: typeof pages[number]) => string) => { const m = new Map<string, string[]>(); for (const p of idx) (m.get(key(p)) ?? m.set(key(p), []).get(key(p))!).push(p.path); return [...m].filter(([, v]) => v.length > 1); };
  const inbound = new Map<string, number>(); const dead: [string, string][] = [];
  for (const p of pages) for (const m of new Set([...p.html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)].map(x => x[1]))) {
    if (m === p.path) continue; const t = m.endsWith('/') || /\.[a-z0-9]+$/.test(m) ? m : m + '/';
    if (byPath.has(t)) inbound.set(t, (inbound.get(t) ?? 0) + 1); else if (!/\.[a-z0-9]+$/.test(t) && site.files[t.slice(1)] === undefined && !site.assets[t.slice(1)]) dead.push([p.path, m]); }
  return {
    pages: pages.length, indexable: idx.length, inSitemap: locs.length,
    sitemapNoPage: locs.filter(l => !byPath.has(l)), indexableNotInSitemap: idx.filter(p => !locs.includes(p.path)).map(p => p.path), noindexInSitemap: locs.filter(l => byPath.get(l) && !byPath.get(l)!.index),
    dupTitles: group(p => p.title), dupDescriptions: group(p => p.description),
    longTitles: idx.filter(p => p.title.length > 60).map(p => p.path), longDescriptions: idx.filter(p => p.description.length > 155).map(p => p.path),
    orphans: idx.filter(p => p.path !== '/' && !inbound.get(p.path)).map(p => p.path), deadLinks: dead,
    canonicalOff: pages.filter(p => (p.html.match(/<link rel="canonical"/g) ?? []).length !== 1 || !p.html.includes(`<link rel="canonical" href="${origin}${p.path}">`)).map(p => p.path),
    heavy: pages.map(p => [p.path, Buffer.byteLength(p.html)] as [string, number]).filter(x => x[1] > 54 * 1024).sort((a, b) => b[1] - a[1]),
    noLastmod: lastmods.filter(u => !u.includes('<lastmod>')).length,
    h1Off: pages.filter(p => (p.html.match(/<h1[ >]/g) ?? []).length !== 1).map(p => p.path),
  };
}
export function sampleSite() {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), 'utf8'));
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  raw.results = STREAMS.flatMap(st => Array.from({ length: 120 }, (_, i) => st.sessions.flatMap(session => Array.from({ length: maxFor(st.code, session) }, (_x, n) =>
    ({ jurisdiction: st.code, game: st.game, date_et: new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10), session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n + 1 })))).flat());
  raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seo-')), 'f.json'); fs.writeFileSync(f, JSON.stringify(raw));
  return buildSite({ now: new Date('2026-12-14T12:00:00-05:00'), fixtures: f, index: true, analytics: true });
}
if (require.main === module) {
  const r = crawl(sampleSite()); const out = process.argv[2] ?? path.join(__dirname, '..', 'docs', 'seo2', 'crawl_report.md');
  const list = (xs: string[], n = 12) => (xs.length ? xs.slice(0, n).map(x => `\`${x}\``).join(', ') + (xs.length > n ? `, and ${xs.length - n} more` : '') : 'none');
  const md = `# What a crawler meets (SEO-2 C)\n\nFrom a build with made-up rows for every state, analytics on. Run: \`npx tsx scripts/seo-report.ts\`.\n\n| Check | Count | Which |\n|---|---|---|\n| Pages | ${r.pages} | ${r.indexable} may be indexed |\n| Addresses in the sitemaps | ${r.inSitemap} | |\n| Sitemap address with no page (a crawler would get "not found") | ${r.sitemapNoPage.length} | ${list(r.sitemapNoPage)} |\n| Page that may be indexed but is in no sitemap | ${r.indexableNotInSitemap.length} | ${list(r.indexableNotInSitemap)} |\n| Page marked "do not index" that is in a sitemap | ${r.noindexInSitemap.length} | ${list(r.noindexInSitemap)} |\n| Redirects in the sitemap | 0 | the site is plain files: every sitemap address is a page of the build, with its closing slash |\n| Sitemap entry with no date | ${r.noLastmod} | |\n| Two pages with one title | ${r.dupTitles.length} | ${r.dupTitles.slice(0, 5).map(([t, ps]) => `"${t}": ${list(ps, 3)}`).join('; ') || 'none'} |\n| Two pages with one description | ${r.dupDescriptions.length} | ${r.dupDescriptions.slice(0, 5).map(([t, ps]) => `"${t.slice(0, 50)}…": ${list(ps, 3)}`).join('; ') || 'none'} |\n| Title over 60 characters | ${r.longTitles.length} | ${list(r.longTitles)} |\n| Description over 155 characters | ${r.longDescriptions.length} | ${list(r.longDescriptions)} |\n| Page nothing links to | ${r.orphans.length} | ${list(r.orphans)} |\n| Link to a page that is not there | ${r.deadLinks.length} | ${r.deadLinks.slice(0, 8).map(([a, b]) => `\`${a}\` → \`${b}\``).join(', ') || 'none'} |\n| Canonical missing, doubled or not the page's own | ${r.canonicalOff.length} | ${list(r.canonicalOff)} |\n| Not exactly one H1 | ${r.h1Off.length} | ${list(r.h1Off)} |\n| Page over 54 KB (the build stops at 60) | ${r.heavy.length} | ${r.heavy.slice(0, 8).map(([p, n]) => `\`${p}\` ${n}`).join(', ') || 'none'} |\n`;
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, md); console.log(md);
  process.exit(r.sitemapNoPage.length || r.dupTitles.length || r.orphans.length || r.deadLinks.length || r.canonicalOff.length ? 1 : 0);
}
