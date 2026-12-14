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
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SITE, type Scope } from './config';
import { etClock, etDate, isReleased, loadData, type ResultRow, type SiteData } from './data';
import { lintPage, VERBATIM, type SiteFinding } from './lint';
import { datePage, homePage, howPage, freePage, notFoundPage, numberPage, privacyPage, proPage, recordPage, streamPage, termsPage, todayPage, type Ctx, type Page } from './render';
import { STREAMS } from './streams';

/** When a board first went up on the site: ET clock time, and whether that was before the day's first draw. */
export interface FirstSeen { t: string; b: boolean }
export interface BuildOptions {
  now?: Date; fixtures?: string; empty?: boolean; index?: boolean; analyticsToken?: string;
  /** `first` from the build.json that is live now, so a later build keeps the original time. */
  prior?: Record<string, FirstSeen>;
  /** Also build one stream, one date and one number page from MADE-UP rows, marked SAMPLE. Never uploaded. */
  samples?: boolean;
}
export interface BuildResult { pages: Page[]; files: Record<string, string>; assets: Record<string, string>; findings: SiteFinding[]; data: SiteData; now: Date; first: Record<string, FirstSeen> }

/** No draw in any stream is earlier than this ET hour; a board first seen before it went up "before the draws". */
const FIRST_DRAW_HOUR_ET = 11;
const etHour = (now: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit' }).format(now));

/** Made-up verified rows for the SAMPLE pages only. */
function sampleResults(today: string): ResultRow[] {
  const out: ResultRow[] = [];
  const codes = ['FL', 'GA', 'NY', 'TX', 'OH', 'NJ', 'PA', 'VA', 'NC'];
  for (let d = 1; d <= 35; d++) {
    const date = new Date(Date.parse(today + 'T12:00:00Z') - d * 86400000).toISOString().slice(0, 10);
    codes.forEach((jurisdiction, j) => (['midday', 'evening'] as const).forEach((session, k) => {
      const result_digits = d % 9 === 0 && j < 2 ? '482' : String((d * 37 + j * 113 + k * 59 + 7) % 1000).padStart(3, '0');
      out.push({ jurisdiction, game: 'Pick 3', date_et: date, session, result_digits, comboset_sorted: '', source: `official_${jurisdiction.toLowerCase()}`, verified_at: date });
    }));
  }
  return out;
}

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
  const today = etDate(now);
  // The stamp (design 1.6): the time a board FIRST went up here, carried from build to build.
  const first: Record<string, FirstSeen> = {};
  const todayKey = `allday:${today}`;
  for (const [k, v] of Object.entries(opts.prior ?? {})) if (k.slice(-10) >= etDate(new Date(now.getTime() - 3 * 86400000))) first[k] = v;
  if (data.boards.some(b => b.scope === 'allday' && b.slate_date === today) && !first[todayKey]) first[todayKey] = { t: etClock(now), b: etHour(now) < FIRST_DRAW_HOUR_ET };
  const ctx: Ctx = {
    data, today, publishedClock: etClock(now), noindex: !index, analyticsToken: opts.analyticsToken,
    firstPublished: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, v.t])),
    beforeDraws: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, v.b])),
  };

  // No stream page is open: a stream opens only when its last 30 days are
  // verified against the lottery's own source (R2f), and none is yet.
  const pages = [homePage(ctx, []), todayPage(ctx), recordPage(ctx), howPage(ctx), freePage(ctx), proPage(ctx), privacyPage(ctx), termsPage(ctx), notFoundPage(ctx)];
  if (opts.samples) {
    const rs = sampleResults(today);
    const o = { sample: true };
    pages.push(streamPage(ctx, STREAMS.find(x => x.code === 'FL')!, rs, o), datePage(ctx, rs[0].date_et, rs, o), numberPage(ctx, '482', rs, o));
  }

  const findings: SiteFinding[] = [];
  const seen = new Set<string>();
  for (const p of pages) {
    if (seen.has(p.path)) findings.push({ page: p.path, where: 'path', rule: 'duplicate-path', term: p.path });
    seen.add(p.path);
    findings.push(...lintPage(p.path, p.html));
    for (const id of ['reference', 'helpline', 'notAffiliated', 'short'] as const) {
      if (!p.html.includes(VERBATIM[id])) findings.push({ page: p.path, where: 'footer', rule: `verbatim-${id}-missing`, term: '' });
    }
    if (!p.html.includes(`<link rel="canonical" href="${SITE.origin}`)) findings.push({ page: p.path, where: 'head', rule: 'canonical-host', term: '' });
    if (!index && !p.html.includes('<meta name="robots" content="noindex">')) findings.push({ page: p.path, where: 'head', rule: 'noindex-missing', term: '' });
    // R3 / E2 — the generator's own guard, independent of the views.
    for (const [scope, date] of boardsIn(p.html)) {
      if (!isReleased(date, scope, now)) findings.push({ page: p.path, where: 'board', rule: 'board-before-release', term: `${scope}:${date}` });
    }
    // Design 4.1: HTML + CSS + JS under 60 KB per page before fonts.
    if (Buffer.byteLength(p.html) > 60 * 1024) findings.push({ page: p.path, where: 'html', rule: 'page-over-60kb', term: String(Buffer.byteLength(p.html)) });
    // No secret, key or connection string may reach a built file (L).
    if (/postgres(ql)?:\/\/|service_role|eyJhbGciOi|supabase\.co/i.test(p.html)) findings.push({ page: p.path, where: 'html', rule: 'no-secret-in-output', term: '' });
  }
  for (const id of ['definition'] as const) {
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
  const assets: Record<string, string> = {
    'fonts/atkinson-400.woff2': join(__dirname, 'assets/fonts/atkinson-400.woff2'),
    'fonts/atkinson-700.woff2': join(__dirname, 'assets/fonts/atkinson-700.woff2'),
    'fonts/archivo-expanded-700-digits.woff2': join(__dirname, 'assets/fonts/archivo-expanded-700-digits.woff2'),
    'fonts/LICENSE-AtkinsonHyperlegible-OFL.txt': join(__dirname, 'assets/fonts/LICENSE-AtkinsonHyperlegible-OFL.txt'),
    'fonts/LICENSE-Archivo-OFL.txt': join(__dirname, 'assets/fonts/LICENSE-Archivo-OFL.txt'),
    'anchor.jpg': join(__dirname, 'assets/anchor.jpg'),
  };
  const partial: BuildResult = { pages, files, assets, findings, data, now, first };
  files['build.json'] = JSON.stringify({ line: summaryLine(partial), built_at: now.toISOString(), source: data.source, pages: pages.length, first }) + '\n';
  files['_headers'] += `\n/build.json\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-store\n\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
  files['favicon.svg'] = FAVICON;
  files['og.svg'] = OG;
  return { pages, files, assets, findings, data, now, first };
}

export function writeSite(result: BuildResult, outDir: string): void {
  rmSync(outDir, { recursive: true, force: true });
  for (const [rel, body] of Object.entries(result.files)) {
    const f = join(outDir, rel);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, body);
  }
  for (const [rel, src] of Object.entries(result.assets)) {
    const f = join(outDir, rel);
    mkdirSync(dirname(f), { recursive: true });
    copyFileSync(src, f);
  }
}

/** One line for the run summary (Admin banner, workflow summary). */
export function summaryLine(r: BuildResult): string {
  const d = r.data;
  const latest = (scope: Scope) => [...new Set(d.boards.filter(b => b.scope === scope).map(b => b.slate_date))].sort().pop() ?? 'none';
  const rows = d.source === 'none' ? 'no rows (views not in use)' : `${d.source} rows; boards allday ${latest('allday')}, midday ${latest('midday')}, evening ${latest('evening')}`;
  return `SITE BUILD ${etDate(r.now)} ${etClock(r.now)} ET: ${r.pages.length} pages, ${rows}; ${r.pages.filter(p => p.index).length} indexable; lint ${r.findings.length ? `FAILED (${r.findings.length})` : 'clean'}`;
}

/** `first` of the build that is live now. Best effort: an unreadable file just means the time restarts. */
async function fetchPrior(origin: string): Promise<Record<string, FirstSeen>> {
  try {
    const res = await fetch(`${origin}/build.json?t=${Date.now()}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return {};
    const j = await res.json();
    return j && typeof j.first === 'object' && j.first ? j.first : {};
  } catch { return {}; }
}

if (require.main === module) {
  (async () => {
    const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
    const has = (k: string) => process.argv.includes(`--${k}`);
    const out = arg('out') ?? join(__dirname, 'dist');
    const nowArg = arg('now');
    const priorOrigin = process.env.SITE_LIVE_ORIGIN;
    const result = buildSite({
      now: nowArg ? new Date(nowArg) : undefined,
      empty: has('empty'),
      samples: has('samples'),
      fixtures: has('fixtures') ? join(__dirname, 'fixtures', 'sample.json') : undefined,
      index: process.env.SITE_INDEX === '1',
      analyticsToken: process.env.SITE_CF_ANALYTICS_TOKEN || undefined,
      prior: priorOrigin ? await fetchPrior(priorOrigin) : {},
    });
    console.log(summaryLine(result));
    if (result.findings.length) {
      for (const f of result.findings) console.error(`  BLOCKED ${f.page} [${f.where}] ${f.rule}${f.term ? `: "${f.term}"` : ''}`);
      console.error('Nothing was written. The last good site stays up.');
      process.exit(1);
    }
    writeSite(result, out);
    console.log(`wrote ${Object.keys(result.files).length + Object.keys(result.assets).length} files to ${out}`);
  })();
}
