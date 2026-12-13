/**
 * Page templates. Plain strings, no client JavaScript, system fonts, one small
 * inline stylesheet (G3: 18px body, large digits, AA contrast, 48px targets,
 * no pop-ups, no carousels, readable with scripts off).
 *
 * ALL COPY HERE IS PLACEHOLDER inside the copy law (I6). Ledger writes the
 * final text for /, /today/, /free/, /pro/, /how-it-works/ and the titles.
 */
import { SITE, SCOPES, SCOPE_LABEL, withUtm, type PageType, type Scope } from './config';
import { VERBATIM } from './lint';
import { STREAMS, streamLabel } from './streams';
import type { BoardRow, MatchRow, SiteData } from './data';

export interface Page { path: string; html: string; type: PageType; index: boolean }
export interface Ctx { data: SiteData; today: string; publishedClock: string; noindex: boolean; analyticsToken?: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const agency = () => (SITE.vocab === 'search' ? 'state lottery' : 'state draw operator');
export const fmtDate = (d: string) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const fmtShort = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

const CSS = `
:root{--bg:#0A0A0F;--panel:#15132f;--line:#2f2a66;--text:#F4F4FA;--dim:#B9B8D3;--purple:#C084FC;--gold:#FBBF24;--cyan:#22D3EE}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:18px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:var(--cyan)}main,header,footer{max-width:720px;margin:0 auto;padding:0 18px}
header{padding-top:18px;padding-bottom:6px;display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center}
.brand{font-weight:800;font-size:20px;color:var(--text);text-decoration:none;letter-spacing:.02em}.brand b{color:var(--gold)}
nav a{display:inline-block;min-height:48px;line-height:48px;padding:0 8px;color:var(--dim);text-decoration:none}
h1{font-size:30px;line-height:1.2;margin:18px 0 12px}h2{font-size:23px;margin:34px 0 10px;color:var(--purple)}
p{margin:0 0 14px}.dim{color:var(--dim)}.small{font-size:16px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
.board{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}
.tile{background:#0f0d24;border:2px solid var(--line);border-radius:12px;padding:12px 6px;text-align:center}
.tile .d{font-size:34px;font-weight:800;letter-spacing:.12em;font-variant-numeric:tabular-nums}
.tile .m{font-size:15px;color:var(--dim);min-height:22px}.tile.match{border-color:var(--gold)}.tile.match .m{color:var(--gold);font-weight:700}
.btn{display:block;min-height:52px;line-height:52px;text-align:center;border-radius:12px;font-weight:800;text-decoration:none;margin:12px 0;padding:0 14px}
.btn.primary{background:var(--gold);color:#17120a}.btn.second{border:2px solid var(--purple);color:var(--text)}
table{width:100%;border-collapse:collapse;margin:10px 0}th,td{text-align:left;padding:10px 6px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--dim);font-weight:600;font-size:16px}
.strip{display:grid;grid-template-columns:repeat(10,1fr);gap:5px;margin:8px 0 16px}
.cell{aspect-ratio:1;border-radius:6px;border:1px solid var(--line);background:#0f0d24;font-size:11px;color:var(--dim);display:flex;align-items:center;justify-content:center}
.cell.match{background:var(--gold);border-color:var(--gold);color:#17120a;font-weight:800}.cell.wait{border-style:dashed}
ul.plain{list-style:none;padding:0;margin:0;columns:2;column-gap:18px}ul.plain li{padding:5px 0;break-inside:avoid}
footer{margin-top:44px;padding-top:18px;padding-bottom:40px;border-top:1px solid var(--line);color:var(--dim);font-size:16px}
footer a{display:inline-block;min-height:48px;line-height:48px;margin-right:16px}
@media (max-width:420px){.tile .d{font-size:28px}h1{font-size:26px}ul.plain{columns:1}}
`.trim();

function freeUrl(ctx: Ctx, type: PageType, id: string): string {
  return withUtm(ctx.data.config.social_free_group_url || SITE.freeGroupFallback, type, id);
}

function cta(ctx: Ctx, type: PageType): string {
  // G1: the free group is the first ask. The email form joins it in M3 (R9).
  return `<a class="btn primary" href="${esc(freeUrl(ctx, type, 'join_free'))}" rel="noopener">Join the free group</a>`;
}

function layout(ctx: Ctx, p: { path: string; type: PageType; title: string; description: string; h1: string; crumbs?: [string, string][]; body: string; index?: boolean }): Page {
  const canonical = SITE.origin + p.path;
  const index = (p.index ?? true) && !ctx.noindex;
  const crumbs = [['Home', '/'] as [string, string], ...(p.crumbs ?? [])];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.origin + '/' },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE.origin + href })) },
  ];
  const beacon = ctx.analyticsToken
    ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${esc(ctx.analyticsToken)}"}'></script>` : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${esc(canonical)}">
${index ? '' : '<meta name="robots" content="noindex">\n'}<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${SITE.origin}/og.svg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head><body>
<header><a class="brand" href="/">HitMaster <b>ZK6</b></a>
<nav aria-label="Main"><a href="/today/">Today</a><a href="/record/">Record</a><a href="/how-it-works/">How it works</a><a href="/free/">Free group</a></nav></header>
<main>
<h1>${esc(p.h1)}</h1>
${p.body}
</main>
<footer>
<p>18+ only &middot; Not affiliated with or endorsed by any ${agency()}.</p>
<p>${esc(VERBATIM.reference)}</p>
<p>${esc(VERBATIM.helpline)}</p>
<p>${esc(VERBATIM.definition)}</p>
<p><a href="/pro/">Pro</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></p>
</footer>
${beacon}</body></html>
`;
  return { path: p.path, html, type: p.type, index };
}

// ── Boards ──────────────────────────────────────────────────────────────────
function boardBlock(rows: BoardRow[], matches: MatchRow[], graded: boolean): string {
  if (!rows.length) return '';
  const { slate_date, scope } = rows[0];
  const tiles = [...rows].sort((a, b) => a.rank - b.rank).map(r => {
    const ms = matches.filter(m => m.rank === r.rank);
    const straight = ms.find(m => m.match_type === 'straight');
    const best = straight ?? ms[0];
    const label = !graded ? '' : best ? `${best.match_type === 'straight' ? 'STRAIGHT MATCH' : 'BOX MATCH'} &middot; ${esc(streamLabel(best.jurisdiction))}` : 'No match';
    return `<div class="tile${best && graded ? ' match' : ''}"><div class="d">${esc(r.posted_order)}</div><div class="m">${label}</div></div>`;
  }).join('');
  // data-board is what the release-time test reads (E2).
  return `<div class="board" data-board="${scope}:${slate_date}">${tiles}</div>`;
}

const rowsFor = (d: SiteData, date: string, scope: Scope) => d.boards.filter(b => b.slate_date === date && b.scope === scope);
const matchesFor = (d: SiteData, date: string, scope: Scope) => d.matches.filter(m => m.slate_date === date && m.scope === scope);
const isFinal = (d: SiteData, date: string, scope: Scope) => !!d.days.find(x => x.slate_date === date && x.scope === scope)?.graded_final;
const latestDate = (d: SiteData, scope: Scope, pred: (date: string) => boolean = () => true) =>
  [...new Set(d.boards.filter(b => b.scope === scope).map(b => b.slate_date))].sort().reverse().find(pred);

function freeBoardSection(ctx: Ctx): string {
  const date = latestDate(ctx.data, 'allday');
  if (!date) return `<div class="panel"><p>The free board is posted here every morning.</p></div>`;
  const final = isFinal(ctx.data, date, 'allday');
  const head = date === ctx.today ? `Today's free board` : `The free board for ${fmtDate(date)}`;
  return `<h2>${head}</h2>
<p class="dim small">${fmtDate(date)} &middot; Published here ${esc(ctx.publishedClock)} ET.</p>
${boardBlock(rowsFor(ctx.data, date, 'allday'), matchesFor(ctx.data, date, 'allday'), final)}
<p class="dim small">${final ? 'Graded against the day\'s draws.' : 'Six signals, posted before the draw. Graded here after the day\'s draws are in.'}</p>`;
}

function gradedSection(ctx: Ctx, heading: string): string {
  const date = latestDate(ctx.data, 'allday', d => d < ctx.today && isFinal(ctx.data, d, 'allday'));
  if (!date) return '';
  return `<h2>${heading}</h2><p class="dim small">${fmtDate(date)} &middot; every match and every miss.</p>
${boardBlock(rowsFor(ctx.data, date, 'allday'), matchesFor(ctx.data, date, 'allday'), true)}
<p><a href="/record/">See the last 30 days on the record</a></p>`;
}

// ── Pages ───────────────────────────────────────────────────────────────────
export function homePage(ctx: Ctx, openSlugs: Set<string>): Page {
  const list = STREAMS.map(s => `<li>${openSlugs.has(s.slug) ? `<a href="/${s.slug}/">${esc(s.name)}</a>` : esc(s.name)}</li>`).join('');
  return layout(ctx, {
    path: '/', type: 'home',
    title: 'HitMaster ZK6 — six signals a day, graded in the open',
    description: 'Six signals posted every morning before the draw, graded the same day across 42 states and provinces. Every match and every miss on the record.',
    h1: 'Six signals a day, graded in the open',
    body: `<p>${esc(VERBATIM.claim)}</p>
<p>${esc(VERBATIM.definition)}</p>
${freeBoardSection(ctx)}
${cta(ctx, 'home')}
${gradedSection(ctx, 'Yesterday, graded')}
<h2>States and provinces</h2>
<p class="dim small">Each page opens once its results are checked against the ${agency()}'s own published source.</p>
<ul class="plain">${list}</ul>`,
  });
}

export function todayPage(ctx: Ctx): Page {
  const sessions = (['midday', 'evening'] as Scope[]).map(scope => {
    const date = latestDate(ctx.data, scope);
    if (!date) return '';
    const final = isFinal(ctx.data, date, scope);
    return `<h2>${SCOPE_LABEL[scope]} board, ${fmtDate(date)}</h2>
<p class="dim small">Shown here after its release to Pro members.</p>
${boardBlock(rowsFor(ctx.data, date, scope), matchesFor(ctx.data, date, scope), final)}`;
  }).join('\n');
  return layout(ctx, {
    path: '/today/', type: 'today', crumbs: [['Today', '/today/']],
    title: `Today's free board — six signals for ${fmtDate(ctx.today)}`,
    description: 'Today\'s six free signals, posted before the draw and graded the same day. Bookmark this page; it carries the current board every morning.',
    h1: `Today's free board`,
    body: `${freeBoardSection(ctx)}
${cta(ctx, 'today')}
${sessions}
${gradedSection(ctx, 'The last graded board')}
<p class="small"><a href="/pro/">What Pro members get</a></p>`,
  });
}

export function recordPage(ctx: Ctx): Page {
  const dates = [...new Set(ctx.data.boards.filter(b => b.slate_date < ctx.today).map(b => b.slate_date))].sort().reverse().slice(0, 30).reverse();
  const strip = (scope: Scope) => `<h2>${SCOPE_LABEL[scope]} board</h2><div class="strip" data-record="${scope}">${dates.map(d => {
    const has = rowsFor(ctx.data, d, scope).length > 0;
    const final = has && isFinal(ctx.data, d, scope);
    const matched = final && matchesFor(ctx.data, d, scope).length > 0;
    const cls = !has || !final ? 'cell wait' : matched ? 'cell match' : 'cell';
    return `<div class="${cls}" title="${fmtShort(d)}">${d.slice(8)}</div>`;
  }).join('')}</div>`;
  const rows = [...dates].reverse().flatMap(d => SCOPES.flatMap(scope => {
    if (!rowsFor(ctx.data, d, scope).length || !isFinal(ctx.data, d, scope)) return [];
    const ms = matchesFor(ctx.data, d, scope);
    const seen = new Set<string>();
    const lines = ms.filter(m => { const k = `${m.rank}|${m.jurisdiction}|${m.match_type}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => a.rank - b.rank)
      .map(m => `${esc(m.posted_order)} &middot; ${m.match_type === 'straight' ? 'STRAIGHT MATCH' : 'BOX MATCH'} &middot; ${esc(streamLabel(m.jurisdiction))}`);
    return [`<tr><td>${fmtShort(d)}</td><td>${SCOPE_LABEL[scope]}</td><td>${lines.length ? lines.join('<br>') : '<span class="dim">No match</span>'}</td></tr>`];
  })).join('');
  return layout(ctx, {
    path: '/record/', type: 'record', crumbs: [['Record', '/record/']],
    title: 'The HitMaster ZK6 record — the last 30 days, every match and every miss',
    description: 'Thirty days of posted signals, graded against the draws. A gold tile is a day a board matched; a dim tile is a day it did not.',
    h1: 'The record: the last 30 days',
    body: `<p>${esc(VERBATIM.claim)}</p>
<p class="dim small">A gold tile is a day that board matched. A dim tile is a day it did not. A dashed tile is not graded yet.</p>
${SCOPES.map(strip).join('\n')}
${cta(ctx, 'record')}
<h2>Day by day</h2>
<table><thead><tr><th>Date</th><th>Board</th><th>Signals that matched, and where</th></tr></thead><tbody>${rows}</tbody></table>
<p class="dim small">${esc(VERBATIM.fairness)}</p>`,
  });
}

export function howPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/how-it-works/', type: 'how', crumbs: [['How it works', '/how-it-works/']],
    title: 'How HitMaster ZK6 works — signals, grading and the record',
    description: 'What a signal is, when the boards are posted, how each day is graded against the draws, and what the record shows.',
    h1: 'How it works',
    body: `<h2>What a signal is</h2><p>${esc(VERBATIM.definition)}</p>
<h2>When the boards are posted</h2><p>Three boards of six signals are posted each morning, before the first draw of the day: All-Day, Midday and Evening. The All-Day board is free and appears here the same morning.</p>
<h2>How a day is graded</h2><p>After the day's draws are in, each signal is compared with every draw it covers. Exact order is a STRAIGHT MATCH. The same three digits in another order is a BOX MATCH. A signal with neither is a miss, and it stays on the record.</p>
<h2>What the record shows</h2><p>${esc(VERBATIM.claim)}</p><p>${esc(VERBATIM.fairness)}</p>
${cta(ctx, 'how')}`,
  });
}

export function freePage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/free/', type: 'free', crumbs: [['Free group', '/free/']],
    title: 'The free HitMaster ZK6 group — the daily board at no cost',
    description: 'The free group gets the full All-Day board every morning and the graded board the next day.',
    h1: 'The free group',
    body: `<p>Members of the free group get the full All-Day board every morning, six signals posted before the draw, and the same board graded afterwards.</p>
${cta(ctx, 'free')}
<p class="dim small">The group is on Facebook. Joining costs nothing.</p>
<p><a href="/today/">See today's free board here</a></p>`,
  });
}

export function proPage(ctx: Ctx): Page {
  const price = ctx.data.config.pro_price_display;
  const link = ctx.data.config.social_pro_url;
  return layout(ctx, {
    path: '/pro/', type: 'pro', crumbs: [['Pro', '/pro/']],
    title: 'HitMaster ZK6 Pro — the Midday and Evening boards before the draw',
    description: 'Pro members get the Midday and Evening boards in full each morning, before the draw.',
    h1: 'HitMaster ZK6 Pro',
    body: `<p>Pro members get all three boards in full each morning: All-Day, Midday and Evening. The Midday and Evening boards appear on this site only after their draws.</p>
${price && link ? `<p>Pro is ${esc(price)}.</p><a class="btn second" href="${esc(withUtm(link, 'pro', 'subscribe_pro'))}" rel="noopener">Subscribe to Pro</a>` : ''}
<p class="dim small">${esc(VERBATIM.definition)}</p>
<p>New here? Start with the free group.</p>
${cta(ctx, 'pro')}`,
  });
}

const DRAFT = '<p class="panel"><strong>Template draft.</strong> This page is a draft awaiting the operator\'s review and is not legal advice.</p>';
export function privacyPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/privacy/', type: 'legal', index: false, crumbs: [['Privacy', '/privacy/']],
    title: 'Privacy — HitMaster ZK6', description: 'What this site collects and what it does not.', h1: 'Privacy',
    body: `${DRAFT}<h2>What this site collects</h2><p>Pages on this site set no cookies. Visits are counted with Cloudflare Web Analytics, which records page views without cookies and without building a profile of a visitor. When a button on this site is used, one count is added for that button for that day; nothing about the visitor is stored with it.</p>
<h2>Links to other sites</h2><p>The free group and Pro are on Facebook. Facebook's own privacy policy applies there.</p>
<h2>Contact</h2><p>Questions about this page can be sent through the free group.</p>`,
  });
}
export function termsPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/terms/', type: 'legal', index: false, crumbs: [['Terms', '/terms/']],
    title: 'Terms — HitMaster ZK6', description: 'The terms for using this site.', h1: 'Terms',
    body: `${DRAFT}<h2>What this site is</h2><p>${esc(VERBATIM.definition)}</p><p>This site is for information. It is for adults aged 18 and over. It is not affiliated with or endorsed by any ${agency()}.</p>
<h2>Results</h2><p>${esc(VERBATIM.reference)}</p><p>${esc(VERBATIM.fairness)}</p>
<h2>No advice</h2><p>Nothing on this site is financial advice or a recommendation to buy a ticket.</p>
<p>${esc(VERBATIM.helpline)}</p>`,
  });
}
export function notFoundPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/404.html', type: 'legal', index: false,
    title: 'Page not found — HitMaster ZK6', description: 'That page is not here.', h1: 'That page is not here',
    body: `<p><a href="/today/">Today's free board</a> &middot; <a href="/record/">The record</a></p>`,
  });
}
