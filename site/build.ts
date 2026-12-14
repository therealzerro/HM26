/**
 * MKT-107 — build the search site into site/dist (gitignored, never committed).
 *
 *   npx tsx site/build.ts                 live rows when SITE_DB_URL is set, else sample rows
 *   npx tsx site/build.ts --empty         pages only, no board / match / result rows
 *   npx tsx site/build.ts --now=<ISO>     build as of another instant (tests)
 *   SITE_INDEX=1                          drop the noindex (launch gate J; off by default)
 *
 * The build BLOCKS (exit 1, nothing uploaded, the last good site stays up) on:
 *   - any copy-law finding on any page (site/lint.ts),
 *   - a page missing the reference line or the helpline,
 *   - a board in the HTML whose release time has not passed (R3 / E2),
 *   - the search-site host missing from a canonical, or a duplicate path.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SITE, type Scope } from './config';
import { etClock, etDate, isReleased, loadData, type SiteData } from './data';
import { lintPage, VERBATIM, type SiteFinding } from './lint';
import { homePage, howPage, freePage, notFoundPage, privacyPage, proPage, recordPage, termsPage, todayPage, type Ctx, type Page } from './render';

export interface BuildOptions { now?: Date; fixtures?: string; empty?: boolean; index?: boolean; analyticsToken?: string }
export interface BuildResult { pages: Page[]; files: Record<string, string>; findings: SiteFinding[]; data: SiteData; now: Date }

/** Every board the HTML carries, as [scope, date] — the release guard reads these. */
export function boardsIn(html: string): [Scope, string][] {
  return [...html.matchAll(/data-board="(allday|midday|evening):(\d{4}-\d{2}-\d{2})"/g)].map(m => [m[1] as Scope, m[2]]);
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#15132f"/><text x="32" y="43" font-family="system-ui,Arial,sans-serif" font-size="30" font-weight="800" text-anchor="middle" fill="#FBBF24">ZK</text></svg>\n`;
const OG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0A0A0F"/><rect x="40" y="40" width="1120" height="550" rx="36" fill="#15132f" stroke="#2f2a66" stroke-width="4"/><text x="600" y="300" font-family="system-ui,Arial,sans-serif" font-size="96" font-weight="800" text-anchor="middle" fill="#F4F4FA">HitMaster <tspan fill="#FBBF24">ZK6</tspan></text><text x="600" y="390" font-family="system-ui,Arial,sans-serif" font-size="40" text-anchor="middle" fill="#B9B8D3">Six signals a day, graded in the open</text></svg>\n`;

export function buildSite(opts: BuildOptions = {}): BuildResult {
  const now = opts.now ?? new Date();
  const data = loadData(now, { fixtures: opts.fixtures, empty: opts.empty });
  const index = !!opts.index;
  const ctx: Ctx = { data, today: etDate(now), publishedClock: etClock(now), noindex: !index, analyticsToken: opts.analyticsToken };

  // No stream page is open: a stream opens only when its last 30 days are
  // verified against the lottery's own source (R2f), and none is yet.
  const openSlugs = new Set<string>();
  const pages = [homePage(ctx, openSlugs), todayPage(ctx), recordPage(ctx), howPage(ctx), freePage(ctx), proPage(ctx), privacyPage(ctx), termsPage(ctx), notFoundPage(ctx)];

  const findings: SiteFinding[] = [];
  const seen = new Set<string>();
  for (const p of pages) {
    if (seen.has(p.path)) findings.push({ page: p.path, where: 'path', rule: 'duplicate-path', term: p.path });
    seen.add(p.path);
    findings.push(...lintPage(p.path, p.html));
    for (const id of ['reference', 'helpline'] as const) {
      if (!p.html.includes(VERBATIM[id])) findings.push({ page: p.path, where: 'footer', rule: `verbatim-${id}-missing`, term: '' });
    }
    if (!p.html.includes(`<link rel="canonical" href="${SITE.origin}`)) findings.push({ page: p.path, where: 'head', rule: 'canonical-host', term: '' });
    if (!index && !p.html.includes('<meta name="robots" content="noindex">')) findings.push({ page: p.path, where: 'head', rule: 'noindex-missing', term: '' });
    // R3 / E2 — the generator's own guard, independent of the views.
    for (const [scope, date] of boardsIn(p.html)) {
      if (!isReleased(date, scope, now)) findings.push({ page: p.path, where: 'board', rule: 'board-before-release', term: `${scope}:${date}` });
    }
    // No secret, key or connection string may reach a built file (L).
    if (/postgres(ql)?:\/\/|service_role|eyJhbGciOi|supabase\.co/i.test(p.html)) findings.push({ page: p.path, where: 'html', rule: 'no-secret-in-output', term: '' });
  }
  for (const id of ['claim', 'definition'] as const) {
    if (!pages[0].html.includes(VERBATIM[id])) findings.push({ page: '/', where: 'body', rule: `verbatim-${id}-missing`, term: '' });
  }

  const files: Record<string, string> = {};
  for (const p of pages) files[p.path.endsWith('/') ? `${p.path.slice(1)}index.html` : p.path.slice(1)] = p.html;
  const indexable = pages.filter(p => p.index);
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(p => `  <url><loc>${SITE.origin}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`;
  // Crawlers stay allowed so they can read the noindex; the header does the same job for non-HTML files.
  files['robots.txt'] = `User-agent: *\nAllow: /\n${index ? `Sitemap: ${SITE.origin}/sitemap.xml\n` : ''}`;
  const secure = `  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: interest-cohort=()\n`;
  // The pages.dev address is never indexed, before or after launch.
  files['_headers'] = `/*\n${secure}${index ? '' : '  X-Robots-Tag: noindex\n'}\nhttps://:project.pages.dev/*\n  X-Robots-Tag: noindex\n\nhttps://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex\n`;
  // What is live, in one line, for the Admin banner. Nothing here that the pages do not already show.
  const partial: BuildResult = { pages, files, findings, data, now };
  files['build.json'] = JSON.stringify({ line: summaryLine(partial), built_at: now.toISOString(), source: data.source, pages: pages.length }) + '\n';
  files['_headers'] += `\n/build.json\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-store\n`;
  files['favicon.svg'] = FAVICON;
  files['og.svg'] = OG;
  return { pages, files, findings, data, now };
}

export function writeSite(result: BuildResult, outDir: string): void {
  rmSync(outDir, { recursive: true, force: true });
  for (const [rel, body] of Object.entries(result.files)) {
    const f = join(outDir, rel);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, body);
  }
}

/** One line for the run summary (Admin banner, workflow summary). */
export function summaryLine(r: BuildResult): string {
  const d = r.data;
  const latest = (scope: Scope) => [...new Set(d.boards.filter(b => b.scope === scope).map(b => b.slate_date))].sort().pop() ?? 'none';
  const rows = d.source === 'none' ? 'no rows (views not in use)' : `${d.source} rows; boards allday ${latest('allday')}, midday ${latest('midday')}, evening ${latest('evening')}`;
  return `SITE BUILD ${etDate(r.now)} ${etClock(r.now)} ET: ${r.pages.length} pages, ${rows}; ${r.pages.filter(p => p.index).length} indexable; lint ${r.findings.length ? `FAILED (${r.findings.length})` : 'clean'}`;
}

if (require.main === module) {
  const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
  const has = (k: string) => process.argv.includes(`--${k}`);
  const out = arg('out') ?? join(__dirname, 'dist');
  const nowArg = arg('now');
  const result = buildSite({
    now: nowArg ? new Date(nowArg) : undefined,
    empty: has('empty'),
    fixtures: has('fixtures') ? join(__dirname, 'fixtures', 'sample.json') : undefined,
    index: process.env.SITE_INDEX === '1',
    analyticsToken: process.env.SITE_CF_ANALYTICS_TOKEN || undefined,
  });
  console.log(summaryLine(result));
  if (result.findings.length) {
    for (const f of result.findings) console.error(`  BLOCKED ${f.page} [${f.where}] ${f.rule}${f.term ? `: "${f.term}"` : ''}`);
    console.error('Nothing was written. The last good site stays up.');
    process.exit(1);
  }
  writeSite(result, out);
  console.log(`wrote ${Object.keys(result.files).length} files to ${out}`);
}
