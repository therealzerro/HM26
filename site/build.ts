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
import { JOIN_HOST } from '../constants/searchSite';
import { offerLines, redirectLines } from '../lib/social/postLink';
import { INDEXNOW_KEY } from '../constants/indexNow';
import { OG_SITE_PATH, ogFile, ogPath, ogSiteFile } from './og';
import { PAGE_JS_FILE, pageJs } from './render';
import { TAG_FILE, TAG_STATIC_JS } from '../constants/analytics';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { SCOPES, SITE, assertBotSiteKey, boardStillPath, type PageType, type Scope } from './config';
import { etClock, etDate, isReleased, loadData, struckKey, struckRows, readPro7FromDatabase, readProBriefFromDatabase, readProWeekFromDatabase, releaseInstant, type ResultRow, type SiteData } from './data';
import { lintPage, VERBATIM, type SiteFinding } from './lint';
import { SOCIAL_SPRITE, boardSetAt, onTime, datePage, homePage, howPage, freePage, notFoundPage, numberPage, privacyPage, proPage, recordPage, recordPages, recordStreams, recordDaysOf, provenEarly, streamMonthPage, partPage, partsOf, resultsIndexPage, searchPages, gamePage, aboutPage, gradePage, GAME_PAGES, streamPage, termsPage, todayPage, type Ctx, type Page } from './render';
import { PAGE_ONLY, STREAMS } from './streams';
import { proofJson, publicBest } from './recordSlate';
import { outlinesJson } from '../lib/stateOutline';
import { VIDEO_LIST_PATH, videoCoverPath } from '../constants/social';
import { fetchVideos, latestJson, type SiteVideo } from './videos';

export interface BuildOptions {
  /** MKT-114: the newest videos with our own cover copies (fetchVideos). Absent or empty = an empty list is written. */
  videos?: SiteVideo[];
  now?: Date; fixtures?: string; empty?: boolean; index?: boolean; analyticsToken?: string; analytics?: boolean;
  /** A released Pro Brief image already on disk: its board date and file. */
  proBrief?: { date: string; file: string };
  /** PRO-WEEK-1: the offer window as read at build time (readProWeekFromDatabase). Absent = closed. */
  proWeek?: { open: boolean; ends_at: string | null };
  /** PRO7-1: the operator's switch, read when the site is built: /ig and /yt open the offer page while it is on. */
  pro7?: boolean;
  /** Also build one stream, one date and one number page from MADE-UP rows, marked SAMPLE. Never uploaded. */
  samples?: boolean;
  /** Where the email's board stills are (board_allday_<date>.jpg). Default: assets/marketing/email. */
  boardStillDir?: string;
}

/** The email's board picture is kept on the site for this many of the newest released All-Day boards. */
export const BOARD_STILL_DAYS = 7;
/**
 * MKT-110 C3 (Ledger 2026-12-15) — picture hosting for the welcome email. Each publish copies the
 * cropped reel still of the newest released All-Day boards to a stable address
 * (`boardStillPath(date)`, site/config.ts). ONLY a date whose All-Day board is already released at
 * build time is copied, so the picture is never on the site before the board is. No page shows or
 * links it: nothing a visitor sees changes. A date with no still on disk is skipped (the email then
 * draws its tile grid).
 */
/** MKT-111: only a FULLY GRADED day's picture is hosted. A picture of an open board would show all six at a public address. */
export function boardStills(gradedAlldayDates: string[], dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of [...gradedAlldayDates].sort().slice(-BOARD_STILL_DAYS)) {
    const f = join(dir, `board_allday_${d}.jpg`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && existsSync(f)) out[boardStillPath(d).replace(/^\//, '')] = f;
  }
  return out;
}
export interface BuildResult { pages: Page[]; files: Record<string, string>; assets: Record<string, string>; findings: SiteFinding[]; data: SiteData; now: Date; /** Flags for the summary line (a board set after the first draw, or no set time at all). */ flags: string[] }

/** Made-up verified rows for the SAMPLE pages only. */
function sampleResults(today: string): ResultRow[] {
  const out: ResultRow[] = [];
  const codes = ['FL', 'GA', 'NY', 'TX', 'OH', 'NJ', 'PA', 'VA', 'NC'];
  for (let d = 1; d <= 35; d++) {
    const date = new Date(Date.parse(today + 'T12:00:00Z') - d * 86400000).toISOString().slice(0, 10);
    codes.forEach((jurisdiction, j) => (['midday', 'evening'] as const).forEach((session, k) => {
      const result_digits = d % 9 === 0 && j < 2 ? '482' : String((d * 37 + j * 113 + k * 59 + 7) % 1000).padStart(3, '0');
      out.push({ jurisdiction, game: 'Pick 3', date_et: date, session, result_digits, comboset_sorted: '', checked: true, draw_no: 1 });
    }));
  }
  return out;
}

/** The newest released Pro Brief is shown for this many days, then the block is hidden. */
export const BRIEF_MAX_AGE_DAYS = 7;

/**
 * Days whose Pro Brief may be shown, newest first: every one of the day's three
 * boards has passed public release at `now`. Today is never in the list.
 */
export function briefDays(now: Date, lookback = BRIEF_MAX_AGE_DAYS): string[] {
  const today = etDate(now);
  const out: string[] = [];
  for (let i = 1; i <= lookback; i++) {
    const d = new Date(Date.parse(today + 'T12:00:00Z') - i * 86400000).toISOString().slice(0, 10);
    if (SCOPES.every(s => releaseInstant(d, s).getTime() <= now.getTime())) out.push(d);
  }
  return out;
}
/** Fetch the newest released brief into a temp file. Only released days are ever requested. */
/**
 * OFF since 2026-12-14 (Ledger): the public bucket holds a LATER-STATE brief
 * (Midday resolved, All-Day live), not the morning Pro Brief with all 18
 * numbers. The block stays hidden until the daily run stores the morning
 * brief privately and the build reads it from there. Do not turn this on to
 * read the public bucket again.
 */
export const PRO_BRIEF_FROM_PUBLIC_BUCKET = false;
export async function fetchProBrief(now: Date, dir: string): Promise<{ date: string; file: string } | undefined> {
  // The private store first: the morning brief, released by the database's own clock.
  const stored = readProBriefFromDatabase(dir);
  if (stored) return stored;
  if (!PRO_BRIEF_FROM_PUBLIC_BUCKET) return undefined;
  for (const d of briefDays(now)) {
    try {
      const res = await fetch(`${SITE.briefBase}/${d}/hm-pro-brief-${d}.png`, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1000 || buf.readUInt32BE(0) !== 0x89504e47) continue; // not a PNG
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `pro-brief-${d}.png`);
      writeFileSync(file, buf);
      return { date: d, file };
    } catch { /* no brief is a normal day; the block is simply left out */ }
  }
  return undefined;
}

/** Every board the HTML carries, as [scope, date] — the release guard reads these. */
export function boardsIn(html: string): [Scope, string][] {
  return [...html.matchAll(/data-board="(allday|midday|evening):(\d{4}-\d{2}-\d{2})"/g)].map(m => [m[1] as Scope, m[2]]);
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#15132f"/><text x="32" y="43" font-family="system-ui,Arial,sans-serif" font-size="30" font-weight="800" text-anchor="middle" fill="#FBBF24">ZK</text></svg>\n`;
const OG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0A0A0F"/><rect x="40" y="40" width="1120" height="550" rx="36" fill="#15132f" stroke="#2f2a66" stroke-width="4"/><text x="600" y="300" font-family="system-ui,Arial,sans-serif" font-size="96" font-weight="800" text-anchor="middle" fill="#F4F4FA">HitMaster <tspan fill="#FBBF24">ZK6</tspan></text><text x="600" y="390" font-family="system-ui,Arial,sans-serif" font-size="40" text-anchor="middle" fill="#B9B8D3">Six signals a day, graded in the open</text></svg>\n`;

export function buildSite(opts: BuildOptions = {}): BuildResult {
  assertBotSiteKey('SITE_TURNSTILE_SITE_KEY', SITE.lead.siteKey);
  const now = opts.now ?? new Date();
  const data = loadData(now, { fixtures: opts.fixtures, empty: opts.empty });
  const index = !!opts.index;
  const today = etDate(now);
  // The stamp: the shown All-Day board's own creation time. Flag it when it is not before the first draw.
  const flags: string[] = [];
  const allday = [...new Set(data.boards.filter(x => x.scope === 'allday').map(x => x.slate_date))].sort();
  const shown = allday.includes(today) ? today : allday.filter(d => d < today).pop();
  if (shown) {
    const set = boardSetAt(data.boards.filter(x => x.scope === 'allday' && x.slate_date === shown), data.cutoffs);
    if (!set) flags.push(`NO STAMP: board ${shown} has no set time`);
    else if (!set.before) flags.push(`LATE BOARD: ${shown} set ${set.clock} ET, not before the first draw`);
  }
  // A brief is shown only when all three of its day's boards are released at build time (checked again here).
  // ...and only while it is at most BRIEF_MAX_AGE_DAYS old: an older brief hides the block (Ledger 2026-12-14).
  const brief = opts.proBrief && briefDays(now, BRIEF_MAX_AGE_DAYS).includes(opts.proBrief.date)
    // ...and only of a day whose three boards were all on time: the page says members had them before the draws.
    && (['midday', 'evening', 'allday'] as const).every(s => onTime(data.boards.filter(x => x.scope === s && x.slate_date === opts.proBrief!.date), data.cutoffs)) ? opts.proBrief : undefined;
  const ctx: Ctx = { data, today, publishedClock: etClock(now), noindex: !index, analyticsToken: opts.analyticsToken, analytics: opts.analytics === true,
    alldayDue: releaseInstant(today, 'allday').getTime() <= now.getTime(),
    proBrief: brief ? { date: brief.date, src: `/img/pro-brief-${brief.date}.png` } : undefined,
    proWeek: opts.proWeek?.open === true };

  // MKT-107 A2 (12/13): every stream with a row on record has its page, rebuilt on every import.
  const withRows = new Set(data.results.map(r => r.jurisdiction));
  const open = STREAMS.filter(x => withRows.has(x.code));
  const pages = [homePage(ctx, open), todayPage(ctx, open), recordPage(ctx), howPage(ctx), freePage(ctx, open), proPage(ctx), aboutPage(ctx), gradePage(ctx), privacyPage(ctx), termsPage(ctx), notFoundPage(ctx)];
  for (const st of open) pages.push(streamPage(ctx, st, data.results));
  for (const st of recordStreams(ctx)) for (let n = 1; n <= recordPages(ctx); n++) pages.push(recordPage(ctx, st, n));   // JOIN-PROOF-1: the record, one state at a time
  // SEO-2 B: one page for each part of the day in the states people search that way. Only with real rows (never thin).
  for (const st of open) for (const z of partsOf(st, data.results)) pages.push(partPage(ctx, st, z, data.results));
  // Date pages from the history start, and all 1,000 number pages (A2). Built only when results are on record.
  if (data.results.length) {
    const since = data.results.filter(r => r.date_et >= SITE.historyStart);
    const byDate = new Map<string, ResultRow[]>();
    const bySet = new Map<string, ResultRow[]>();
    for (const r of since) {
      (byDate.get(r.date_et) ?? byDate.set(r.date_et, []).get(r.date_et)!).push(r);
      const k = r.result_digits.split('').sort().join('');
      (bySet.get(k) ?? bySet.set(k, []).get(k)!).push(r);
    }
    const dates = [...byDate.keys()].sort();
    dates.forEach((d, i) => pages.push(datePage(ctx, d, byDate.get(d)!, { prev: dates[i - 1], next: dates[i + 1] })));
    // One page per stream per MONTH (SEO order 2026-12-15 7:14 PM: no page per draw), linked from the state page's results rows.
    for (const st of STREAMS) {
      const mine = new Map<string, ResultRow[]>();
      for (const r of since) if (r.jurisdiction === st.code && st.sessions.includes(r.session)) (mine.get(r.date_et.slice(0, 7)) ?? mine.set(r.date_et.slice(0, 7), []).get(r.date_et.slice(0, 7))!).push(r);
      const ms = [...mine.keys()].sort();
      // Ruling 1f (Ledger 8:06 PM): the stream's last 7 draw days are open on its month pages, as on its state page; older rows are soft gated.
      const open = new Set([...new Set([...mine.values()].flat().map(r => r.date_et))].sort().reverse().slice(0, 7));
      ms.forEach((m, i) => pages.push(streamMonthPage(ctx, st, m, mine.get(m)!, { prev: ms[i - 1], next: ms[i + 1], open })));
    }
    pages.push(resultsIndexPage(ctx));
    // SEO-1 item 3: the search pages. Each answers the searcher first, then our board and results.
    for (const sp of searchPages(ctx)) pages.push(sp);
    for (const g of GAME_PAGES) { const gp = gamePage(ctx, g); if (gp) pages.push(gp); }
    const coverage = new Set(since.map(r => r.jurisdiction)).size;
    for (let i = 0; i < 1000; i++) {
      const nnn = String(i).padStart(3, '0');
      pages.push(numberPage(ctx, nnn, bySet.get(nnn.split('').sort().join('')) ?? [], { coverage }));
    }
  }
  // MD-PAGE-01 (Ledger 2026-12-15 7:39 PM, D): a page-only state's page and its month pages, from its own rows. Those rows are
  // passed to these pages and to nothing else: no date page, number page, record, count or coverage line reads them.
  for (const st of PAGE_ONLY) {
    const mine = (data.pageOnly ?? []).filter(r => r.jurisdiction === st.code && st.sessions.includes(r.session) && /^\d{3}$/.test(r.result_digits));
    if (!mine.length) continue;
    pages.push(streamPage(ctx, st, mine));
    const byMonth = new Map<string, ResultRow[]>();
    for (const r of mine) if (r.date_et >= SITE.historyStart) (byMonth.get(r.date_et.slice(0, 7)) ?? byMonth.set(r.date_et.slice(0, 7), []).get(r.date_et.slice(0, 7))!).push(r);
    const ms = [...byMonth.keys()].sort();
    const open = new Set([...new Set(mine.map(r => r.date_et))].sort().reverse().slice(0, 7));
    ms.forEach((m, i) => pages.push(streamMonthPage(ctx, st, m, byMonth.get(m)!, { prev: ms[i - 1], next: ms[i + 1], open })));
  }
  if (opts.samples) {
    const rs = sampleResults(today);
    const o = { sample: true };
    if (!withRows.has('FL')) pages.push(streamPage(ctx, STREAMS.find(x => x.code === 'FL')!, rs, o));
    if (!data.results.length) pages.push(datePage(ctx, rs[0].date_et, rs, o), numberPage(ctx, '482', rs, o));
    // 5:12 PM order: sample pages for one single-draw and one shared-draw stream, and one stream date page.
    for (const code of ['MN', 'ME,NH,VT', 'CT']) if (!withRows.has(code)) pages.push(streamPage(ctx, STREAMS.find(x => x.code === code)!, rs.filter(r => r.jurisdiction === 'FL').map(r => ({ ...r, jurisdiction: code })), o));
    if (!data.results.length) { const fl = STREAMS.find(x => x.code === 'FL')!; const ym = rs[0].date_et.slice(0, 7); pages.push(streamMonthPage(ctx, fl, ym, rs.filter(r => r.jurisdiction === 'FL' && r.date_et.slice(0, 7) === ym), o)); }
  }

  const findings: SiteFinding[] = [];
  // SEO order 6: titles and descriptions are unique across the site.
  for (const field of ['title', 'description'] as const) {
    const seen = new Map<string, string>();
    for (const p of pages) {
      if (p.sample || p.path === '/404.html') continue;
      const was = seen.get(p[field]);
      if (was) findings.push({ page: p.path, where: field, rule: `duplicate-${field}`, term: was }); else seen.set(p[field], p.path);
    }
  }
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
    // Stream pages: 110 KB (statistics ruling D1).
    // Stream pages v2 (Ledger 2026-12-14): 45 KB before fonts. Every other page: 60 KB.
    // Ledger 12/15 2:57 PM: 60 KB is the limit; any page over 58 KB is reported in the summary line.
    if (Buffer.byteLength(p.html) > 58 * 1024 && Buffer.byteLength(p.html) <= 60 * 1024) flags.push(`NEAR BUDGET: ${p.path} is ${(Buffer.byteLength(p.html) / 1024).toFixed(1)} KB`);
    const budget = 60 * 1024; // MKT-111: one budget, 60 KB a page (state pages were held to 45 before v3)
    if (Buffer.byteLength(p.html) > budget) findings.push({ page: p.path, where: 'html', rule: 'page-over-60kb', term: String(Buffer.byteLength(p.html)) });
    // No secret, key or connection string may reach a built file (L).
    // The email box's own endpoint (MKT-109) is the one address of ours a page may carry: it is a public form target, not a key.
    if (/postgres(ql)?:\/\/|service_role|eyJhbGciOi|supabase\.co/i.test(p.html.split(SITE.lead.endpoint).join('').split(SITE.lead.boardEndpoint).join(''))) findings.push({ page: p.path, where: 'html', rule: 'no-secret-in-output', term: '' });
  }
  // MKT-111 hard gate, checked once more on what the pages were drawn from: an ungraded board never holds a row past the 1st.
  // Each set is held to its OWN grading list: the whole history (JOIN-PROOF-1) reaches past the 45 days of the main one.
  for (const set of [data, data.history]) {
    if (!set) continue;
    const struck = struckRows(set.matches), final = new Set(set.days.filter(x => x.graded_final).map(x => `${x.slate_date}|${x.scope}`));   // the one exception: a number with a straight match (site/data.ts hardGate)
    for (const b of set.boards) if (b.rank > 1 && !struck.has(struckKey(b)) && !final.has(`${b.slate_date}|${b.scope}`)) findings.push({ page: '*', where: 'board', rule: 'ungraded-board-past-first', term: `${b.scope}:${b.slate_date}` });
  }
  for (const id of ['definition'] as const) {
    if (!pages[0].html.includes(VERBATIM[id])) findings.push({ page: '/', where: 'body', rule: `verbatim-${id}-missing`, term: '' });
  }

  const files: Record<string, string> = {};
  for (const p of pages) files[p.path.endsWith('/') ? `${p.path.slice(1)}index.html` : p.path.slice(1)] = p.html;
  const indexable = pages.filter(p => p.index);
  // SEO order 6: a sitemap index; each page carries lastmod from its own data date.
  const GROUPS: [string, PageType[]][] = [['pages', ['home', 'today', 'record', 'results', 'game', 'guide', 'how', 'grade', 'about', 'free', 'pro']], ['states', ['state', 'statepart', 'statemonth']], ['dates', ['date']], ['numbers', ['number']]];
  const maps = GROUPS.map(([name, types]) => [name, indexable.filter(p => types.includes(p.type))] as const).filter(([, ps]) => ps.length);
  for (const [name, ps] of maps) files[`sitemap-${name}.xml`] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${ps.map(p => `  <url><loc>${SITE.origin}${p.path}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.map(([name, ps]) => `  <sitemap><loc>${SITE.origin}/sitemap-${name}.xml</loc>${ps.some(p => p.lastmod) ? `<lastmod>${ps.map(p => p.lastmod ?? '').sort().pop()}</lastmod>` : ''}</sitemap>`).join('\n')}\n</sitemapindex>\n`;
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
    'fonts/jetbrains-mono-700-subset.woff2': join(__dirname, 'assets/fonts/jetbrains-mono-700-subset.woff2'),
    'fonts/LICENSE-JetBrainsMono-OFL.txt': join(__dirname, 'assets/fonts/LICENSE-JetBrainsMono-OFL.txt'),
    'anchor.jpg': join(__dirname, 'assets/anchor.jpg'),
    [OG_SITE_PATH.slice(1)]: ogSiteFile(),   // the general share picture, a PNG; /og.svg stays for links shared before 12/18
    // SEO-2 C: the share picture of each state that has a page in this build.
    ...Object.fromEntries([...STREAMS, ...PAGE_ONLY].filter(s => ogPath(s) && pages.some(p => p.path === `/${s.slug}/`)).map(s => [ogPath(s)!.slice(1), ogFile(s)])),
    ...(brief ? { [`img/pro-brief-${brief.date}.png`]: brief.file } : {}),
    ...Object.fromEntries((opts.videos ?? []).map(v => [videoCoverPath(v.id).slice(1), v.cover])),
    // `allday` holds released boards only (loadData drops the rest), so no picture gets ahead of its board.
    ...(data.source === 'live' || opts.boardStillDir ? boardStills(allday.filter(d => data.days.some(x => x.slate_date === d && x.scope === 'allday' && x.graded_final)), opts.boardStillDir ?? join(__dirname, '..', 'assets', 'marketing', 'email')) : {}),
  };
  // SEO-2 step 1: the page's own script, one shared file. Its address changes when it does, so it is kept for a year.
  files[PAGE_JS_FILE] = pageJs(); files['_headers'] += `\n/${PAGE_JS_FILE}\n  Cache-Control: public, max-age=31536000, immutable\n`;
  // SITE-SIZE-1: the analytics tag is one shared file, kept by the browser for a day; a page carries one line for it.
  if (opts.analytics) { files[TAG_FILE] = TAG_STATIC_JS + '\n'; files['_headers'] += `\n/${TAG_FILE}\n  Cache-Control: public, max-age=86400\n`; }
  const partial: BuildResult = { pages, files, assets, findings, data, now, flags };
  files['build.json'] = JSON.stringify({ line: summaryLine(partial), built_at: now.toISOString(), source: data.source, pages: pages.length, flags }) + '\n';
  files['_headers'] += `\n/build.json\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-store\n\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/img/board/*\n  X-Robots-Tag: noindex\n`;
  // JOIN-PROOF-1: graded days only (recordDays). The join page reads /proof.json from its own host, so any page may; a board not open to Free yet has no digit in it (BEST-BOARD-1).
  // RECORD-2 Part 5: the outline behind the ZK30 tiles, by state; asked for only when a visitor whose state is known opens the explainer.
  files['zk30-states.json'] = outlinesJson();
  files['proof.json'] = proofJson(recordDaysOf(ctx), today, provenEarly(ctx), publicBest(ctx.data, today, provenEarly(ctx)));
  files['_headers'] += `\n/proof.json\n  Access-Control-Allow-Origin: *\n  X-Robots-Tag: noindex\n  Cache-Control: public, max-age=300\n\n/zk30-states.json\n  X-Robots-Tag: noindex\n  Cache-Control: public, max-age=86400\n`;
  // MKT-114: the video list, readable by the member app's host. One host only: the one the site's own "Log in" points to.
  files[VIDEO_LIST_PATH.slice(1)] = latestJson(opts.videos ?? []);
  const appHost = SITE.siteDoors.freeAccountUrl ? new URL(SITE.siteDoors.freeAccountUrl).origin : '';
  files['_headers'] += `\n/v/*\n  X-Robots-Tag: noindex\n  Cache-Control: public, max-age=300\n${appHost ? `  Access-Control-Allow-Origin: ${appHost}\n` : ''}`;
  // ROUTES-1: the two profile links first, then CONTENT-LEDGER-1 part B: the short address of each post's caption. Rebuilt with every import, so the window moves by itself.
  files['_redirects'] = [...offerLines(`https://${JOIN_HOST}/pro7/`, opts.pro7 === true, '/'), ...redirectLines({ today, back: 56, ahead: 14, pro: false, to: '/' })].join('\n') + '\n';
  // IndexNow: the proof file, public by design. Sending is a separate switch, off (scripts/indexnow.ts).
  files[`${INDEXNOW_KEY}.txt`] = INDEXNOW_KEY;
  files['favicon.svg'] = FAVICON;
  files['og.svg'] = OG;
  files['soc.svg'] = SOCIAL_SPRITE;
  return { pages, files, assets, findings, data, now, flags };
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
  return `SITE BUILD ${etDate(r.now)} ${etClock(r.now)} ET: ${r.pages.length} pages, ${rows}; ${r.pages.filter(p => p.index).length} indexable; lint ${r.findings.length ? `FAILED (${r.findings.length})` : 'clean'}${r.flags.length ? `; ${r.flags.join('; ')}` : ''}`;
}

if (require.main === module) {
  (async () => {
    const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
    const has = (k: string) => process.argv.includes(`--${k}`);
    const out = arg('out') ?? join(__dirname, 'dist');
    const nowArg = arg('now');
    const at = nowArg ? new Date(nowArg) : new Date();
    const proBrief = has('empty') || has('fixtures') ? undefined : await fetchProBrief(at, join(tmpdir(), 'hm-site-brief'));
    const videos = has('empty') || has('fixtures') ? [] : await fetchVideos(join(tmpdir(), 'hm-site-videos'));
    const result = buildSite({
      proBrief, videos,
      now: nowArg ? new Date(nowArg) : undefined,
      empty: has('empty'),
      samples: has('samples'),
      fixtures: has('fixtures') ? join(__dirname, 'fixtures', 'sample.json') : undefined,
      index: process.env.SITE_INDEX === '1',
      proWeek: has('empty') || has('fixtures') ? undefined : readProWeekFromDatabase(),
      pro7: has('empty') || has('fixtures') ? undefined : readPro7FromDatabase(),
      analyticsToken: process.env.SITE_CF_ANALYTICS_TOKEN || undefined,
      analytics: process.env.ANALYTICS_LIVE === '1' && !has('empty') && !has('fixtures'),   // GA-1: the operator's switch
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
