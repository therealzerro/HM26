/**
 * MKT-110 — the welcome email a person gets when they put their address in the box. Ruled design:
 * Ledger's queued order of 2026-12-15 12:47 PM ET, Part A (A1–A10). PURE: it builds subject, HTML
 * and plain text. It sends nothing, and nothing in the repo sends it.
 *
 *  A2  the board is the latest POSTED All-Day board under ITS OWN date: today's reads "Today's
 *      board"; an older one reads "The board for {date}". The caller picks the board; a day with
 *      no posted board is never passed in (six numbers are required here).
 *  A4  "Set {time} Eastern…" shows only when the caller says the board passed the late-board test.
 *  A5  picture = the reel still (scripts/email-board-still.ts).
 *  A6  no hosted picture for that date → a plain six-tile grid in its place; the alt text stays.
 *  A7  two doors, web app first (gold), the free Facebook group second (outline).
 *  A8  the Pro line ends "Go Pro on the site · Go Pro on Facebook"; the site link only when given.
 *  A9  every link carries ?src=email, and no link may hold an address.
 *  A10 it REFUSES to build without an unsubscribe link, a postal address, and a web app address on
 *      the real domain.
 * Voice: the public site's (MKT-108 R-4).
 */
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../constants/proOffer';
import { PRO_TIME } from '../constants/openTimes';
import { SEARCH_SITE_HOST } from '../constants/searchSite';

export interface LeadEmailInput {
  /** The board's own date, YYYY-MM-DD (Eastern). */
  date: string;
  /** Today, YYYY-MM-DD (Eastern), at the moment of sending. */
  today: string;
  /** The six posted numbers, in posted order. */
  numbers: string[];
  /**
   * Full https address of the hosted board picture for THIS date. Leave out when none is hosted: the tile grid is drawn.
   * MKT-111 (Ledger 2026-12-15): a picture is hosted only once its day is FULLY GRADED, so it is refused here unless
   * `graded` is true. An open board always goes out as the text tile grid; no picture of it sits at a public address.
   */
  imageUrl?: string;
  /** True only when the board's day is fully graded. Required for a picture. */
  graded?: boolean;
  /** ENERGY for each of the six, in posted order (the value the reels print under a number). Left out: no ENERGY line. */
  energies?: number[];
  /** When the board was set, as shown on it, e.g. "8:23 AM". */
  setAt?: string;
  /** True only when the board passed the late-board test (set before the day's first draw closed). */
  setBeforeDraws?: boolean;
  /** The web app's log-in page, on the real domain. */
  webAppUrl: string;
  freeGroupUrl: string;
  /** Empty until the site's Pro checkout opens: the link is left out, never shown as "soon". */
  proSiteUrl?: string;
  proFacebookUrl?: string;
  /** The site page where that board is graded. */
  gradedUrl: string;
  /** Signed per-address link (no address in it). */
  unsubscribeUrl: string;
  postalAddress: string;
}
export interface LeadEmail { subject: string; preheader: string; html: string; text: string; isToday: boolean; hasPicture: boolean }

export const EMAIL_COPY = {
  subjectToday: "Today's six numbers: {date}",
  subjectOlder: 'Six numbers for {date}',
  preheader: 'Posted before the draw. Checked after.',
  h1Today: "Today's board",
  h1Older: 'The board for {date}',
  dateLine: 'All-Day board · {date}',
  setLine: 'Set {time} Eastern, before the day\'s draws.',
  altToday: "Today's six numbers, in posted order: {numbers}.",
  altOlder: 'The six numbers for {date}, in posted order: {numbers}.',
  bodyToday: "These six are posted for all of today's draws, Midday and Evening. We grade them after the draws and keep every match and every miss.",
  bodyOlder: "These six are posted for all of that day's draws, Midday and Evening. We grade them after the draws and keep every match and every miss.",
  gradeLink: 'See how they graded',
  doorsHeading: 'Two ways to get the board every morning',
  webApp: 'Log in to the HitMaster web app',
  webAppNote: '{host} · Use this email. We send a one-time link, no password.',
  freeGroup: 'Join the free group on Facebook',
  freeNote: 'Free either way. Same six numbers.',
  pro: `Pro gets all 18 numbers at ${PRO_TIME} Eastern: Midday, Evening and All-Day. {price}.`,
  proSite: 'Go Pro on the site',
  proFacebook: 'Go Pro on Facebook',
  posted: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
  definition: 'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
  why: 'You are getting this because you asked for the daily email from HitMaster ZK6.',
  unsubscribe: 'Unsubscribe',
  legal: '18+ only. Not affiliated with or endorsed by any state or provincial gaming agency.',
} as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const longDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const https = (u: string | undefined) => !!u && /^https:\/\/[^\s"<>]+$/.test(u);
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
/** A9: the one tag every link carries. A link that already has it is left as it is. */
export function withSrc(url: string): string {
  const [head, hash] = url.split('#');
  if (/[?&]src=/.test(head)) return url;
  return `${head}${head.includes('?') ? '&' : '?'}src=email${hash !== undefined ? '#' + hash : ''}`;
}
const onRealDomain = (u: string) => { try { const h = new URL(u).hostname; return h === SEARCH_SITE_HOST || h.endsWith('.' + SEARCH_SITE_HOST); } catch { return false; } };

export function renderLeadEmail(i: LeadEmailInput): LeadEmail {
  if (!https(i.unsubscribeUrl)) throw new Error('lead email: no unsubscribe link — it must exist before any send');
  if (!i.postalAddress || i.postalAddress.trim().length < 10) throw new Error('lead email: no postal address — it must be in the footer before any send');
  if (!https(i.webAppUrl) || !onRealDomain(i.webAppUrl)) throw new Error('lead email: the web app address must be on the real domain before any send');
  if (!isDay(i.date) || !isDay(i.today)) throw new Error('lead email: bad date');
  if (i.date > i.today) throw new Error('lead email: the board is dated after today');
  if (i.numbers.length !== 6 || i.numbers.some(n => !/^\d{3}$/.test(n))) throw new Error('lead email: the board is six three-digit numbers — a day with no posted board is never sent as a board');
  for (const [k, u] of [['freeGroupUrl', i.freeGroupUrl], ['gradedUrl', i.gradedUrl]] as const) if (!https(u)) throw new Error(`lead email: ${k} is not an https address`);
  if (i.imageUrl !== undefined && i.imageUrl !== '' && !https(i.imageUrl)) throw new Error('lead email: imageUrl is not an https address');
  if (https(i.imageUrl) && i.graded !== true) throw new Error('lead email: a picture is only for a fully graded board — an open board is sent as the tile grid');
  if (i.energies !== undefined && (i.energies.length !== 6 || i.energies.some(e => !Number.isFinite(e) || e < 0 || e > 999))) throw new Error('lead email: energies is six values, in posted order');
  const C = EMAIL_COPY;
  const isToday = i.date === i.today;
  const hasPicture = https(i.imageUrl);
  const date = longDate(i.date);
  const subject = (isToday ? C.subjectToday : C.subjectOlder).replace('{date}', date);
  const h1 = isToday ? C.h1Today : C.h1Older.replace('{date}', date);
  const body = isToday ? C.bodyToday : C.bodyOlder;
  const preheader = i.setBeforeDraws === true ? C.preheader : C.dateLine.replace('{date}', date);   // "before the draw" only when it was
  const alt = (isToday ? C.altToday : C.altOlder).replace('{date}', date).replace('{numbers}', i.numbers.join(', '));
  const setLine = i.setAt && i.setBeforeDraws === true ? C.setLine.replace('{time}', i.setAt) : null;
  const L = {
    graded: withSrc(i.gradedUrl), app: withSrc(i.webAppUrl), group: withSrc(i.freeGroupUrl), unsub: withSrc(i.unsubscribeUrl),
    proSite: https(i.proSiteUrl) ? withSrc(i.proSiteUrl as string) : null, proFb: https(i.proFacebookUrl) ? withSrc(i.proFacebookUrl as string) : null,
  };
  // A9: no address in any link (the picture address is not a link, but it is held to the same rule).
  for (const u of [...Object.values(L), hasPicture ? (i.imageUrl as string) : null]) if (u && /@|%40/i.test(u)) throw new Error('lead email: a link holds an address');
  const proLinks = [L.proSite ? [C.proSite, L.proSite] : null, L.proFb ? [C.proFacebook, L.proFb] : null].filter(Boolean) as [string, string][];
  const proLine = C.pro.replace('{price}', PRO_PRICE_DISPLAY);
  const appNote = C.webAppNote.replace('{host}', SEARCH_SITE_HOST);
  const INK = '#15132E', NIGHT = '#1E1B4B', PAPER = '#F7F6FC', GOLD = '#FBBF24', LINK = '#6D28D9', SMALL = '#4A4863';
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const mono = "font-family:'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";
  // MKT-111: the grid is styled to the reel look — dark tile, red digits, the ENERGY line.
  const tile = (n: string, k: number) => `<td width="50%" style="padding:5px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#14102B;border:1px solid #5B2333;border-radius:14px;padding:8px 4px 10px;">
<div style="${mono};font-size:12px;line-height:16px;font-weight:700;color:#A78BFA;">#${k + 1}<span style="${font};font-weight:400;color:#A8A3C7;"> &middot; ${C.posted[k]}</span></div><div style="${mono};font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;color:#FF5A4F;padding-left:8px;">${esc(n)}</div>${i.energies ? `<div style="${mono};font-size:11px;line-height:16px;font-weight:700;letter-spacing:1px;color:#FF7A70;">ENERGY ${Math.round(i.energies[k])}</div>` : ''}</td></tr></table></td>`;
  const grid = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" aria-label="${esc(alt)}" style="background:#0A0A0F;"><tr><td style="padding:7px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${[0, 2, 4].map(r => `<tr>${tile(i.numbers[r], r)}${tile(i.numbers[r + 1], r + 1)}</tr>`).join('\n')}
</table></td></tr></table>`;
  const board = hasPicture
    ? `<a href="${esc(L.graded)}"><img src="${esc(i.imageUrl as string)}" width="560" alt="${esc(alt)}" style="display:block;width:100%;max-width:560px;height:auto;border:0;${mono};font-size:18px;line-height:28px;color:#FFFFFF;"></a>`
    : grid;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;opacity:0;">${'&#847;&zwnj;&nbsp;'.repeat(120)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};"><tr><td align="center" style="padding:0 12px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:20px 4px 12px;${font};font-size:17px;font-weight:700;color:${INK};">HitMaster ZK6</td></tr>
<tr><td style="background:${NIGHT};border-radius:16px 16px 0 0;padding:20px 20px 12px;${font};color:${PAPER};">
<h1 style="margin:0 0 4px;font-size:26px;line-height:32px;color:${PAPER};">${esc(h1)}</h1>
<p style="margin:0;font-size:16px;line-height:23px;color:${PAPER};">${esc(C.dateLine.replace('{date}', date))}</p>
</td></tr>
<tr><td style="background:#0A0A0F;padding:0;">${board}</td></tr>
<tr><td style="background:${NIGHT};border-radius:0 0 16px 16px;padding:12px 20px 20px;${font};color:${PAPER};font-size:15px;line-height:22px;">
${setLine ? `<p style="margin:0 0 8px;color:${PAPER};">${esc(setLine)}</p>` : ''}<p style="margin:0 0 8px;color:${PAPER};">${esc(body)}</p>
<p style="margin:0;"><a href="${esc(L.graded)}" style="color:${GOLD};font-weight:700;">${esc(C.gradeLink)}</a></p>
</td></tr>
<tr><td style="padding:24px 4px 0;${font};color:${INK};">
<h2 style="margin:0 0 12px;font-size:20px;line-height:26px;color:${INK};">${esc(C.doorsHeading)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${GOLD}" style="border-radius:14px;"><a href="${esc(L.app)}" style="display:block;padding:16px 20px;${font};font-size:17px;font-weight:700;color:${INK};text-decoration:none;">${esc(C.webApp)}</a></td></tr></table>
<p style="margin:8px 0 14px;text-align:center;font-size:14px;line-height:20px;color:${SMALL};">${esc(appNote)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="border:2px solid ${INK};border-radius:14px;"><a href="${esc(L.group)}" style="display:block;padding:14px 20px;${font};font-size:17px;font-weight:700;color:${INK};text-decoration:none;">${esc(C.freeGroup)}</a></td></tr></table>
<p style="margin:10px 0 0;text-align:center;font-size:15px;line-height:22px;color:${SMALL};">${esc(C.freeNote)}</p>
</td></tr>
${proLinks.length ? `<tr><td style="padding:20px 4px 0;${font};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border:1px solid rgba(21,19,46,.18);border-radius:12px;padding:14px 16px;${font};font-size:15px;line-height:22px;color:${INK};">
${esc(proLine)} ${proLinks.map(([l, u]) => `<a href="${esc(u)}" style="color:${LINK};font-weight:700;white-space:nowrap;">${esc(l)}</a>`).join(' &middot; ')}
</td></tr></table></td></tr>` : ''}
<tr><td style="padding:24px 4px 0;${font};font-size:13px;line-height:19px;color:${SMALL};">
<p style="margin:0 0 10px;">${esc(C.definition)}</p>
<p style="margin:0 0 10px;">${esc(C.why)} <a href="${esc(L.unsub)}" style="color:${LINK};">${esc(C.unsubscribe)}</a></p>
<p style="margin:0 0 4px;">${esc(C.legal)}</p>
<p style="margin:0;">HitMaster ZK6 · ${esc(i.postalAddress.trim())}</p>
</td></tr>
</table></td></tr></table>
</body></html>
`;
  const text = [
    `${h1} — ${C.dateLine.replace('{date}', date)}`,
    i.numbers.join('   '),
    ...(setLine ? [setLine] : []),
    body, `${C.gradeLink}: ${L.graded}`, '',
    C.doorsHeading, `${C.webApp}: ${L.app}`, appNote, `${C.freeGroup}: ${L.group}`, C.freeNote, '',
    ...(proLinks.length ? [proLine, ...proLinks.map(([l, u]) => `${l}: ${u}`), ''] : []),
    C.definition, '', C.why, `${C.unsubscribe}: ${L.unsub}`, C.legal, `HitMaster ZK6 · ${i.postalAddress.trim()}`,
  ].join('\n');
  return { subject, preheader, html, text, isToday, hasPicture };
}

/** The default Pro door on Facebook (the official subscribe link, constants/proOffer.ts). */
export const DEFAULT_PRO_FACEBOOK_URL = SOCIAL_PRO_URL;
