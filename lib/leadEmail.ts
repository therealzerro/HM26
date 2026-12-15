/**
 * MKT-110 (operator, 2026-12-15) — the email a person gets when they put their address in the
 * box: a picture of today's All-Day board (the same screen capture the reel uses), the free ask,
 * and a light Pro line. PURE: it builds subject, HTML and plain text. It sends nothing, and
 * nothing in the repo sends it yet.
 *
 * It REFUSES to build without an unsubscribe link and a postal address: both must exist before
 * the first send (Ledger order 2026-12-15, MKT-109 Part 3).
 *
 * Voice: the public site's (MKT-108 R-4). Copy is DRAFT until Ledger has read it.
 */
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../constants/proOffer';

export interface LeadEmailInput {
  /** Board date, YYYY-MM-DD (Eastern). */
  date: string;
  /** The six posted numbers, in posted order. Used for the picture's alt text and the plain-text part. */
  numbers: string[];
  /** Full https address of the board picture (scripts/email-board-still.ts makes the file). */
  imageUrl: string;
  /** When the board was set, as shown on it, e.g. "8:23 AM". */
  setAt?: string;
  freeGroupUrl: string;
  /** Empty until accounts open: the line is left out, never shown as "soon". */
  freeAccountUrl?: string;
  /** Empty until the site's Pro checkout opens. */
  proSiteUrl?: string;
  proFacebookUrl?: string;
  /** Today's page on the site (the board, then the grading). */
  todayUrl: string;
  unsubscribeUrl: string;
  postalAddress: string;
}
export interface LeadEmail { subject: string; preheader: string; html: string; text: string }

export const EMAIL_COPY = {
  subject: "Today's six numbers: {date}",
  preheader: 'Posted before the draw. Graded the same day.',
  h1: "Today's board",
  dateLine: 'All-Day board · {date}',
  setLine: 'Set {time} Eastern, before the day\'s draws.',
  alt: "Today's six numbers, in posted order: {numbers}.",
  body: "These six cover all of today's draws. We grade them after the draws and keep every match and every miss.",
  gradeLink: 'See them graded tonight',
  freeHeading: 'Get the board every morning',
  freeGroup: 'Join the free group on Facebook',
  freeAccount: 'Create a free account',
  freeNote: 'Free. Same six numbers either way.',
  pro: 'Pro gets all 18 numbers at 8:30 AM Eastern: Midday, Evening and All-Day. {price}.',
  proFacebook: 'Go Pro on Facebook',
  proSite: 'Go Pro on the site',
  definition: 'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
  why: 'You are getting this because you asked for the daily email from HitMaster ZK6.',
  unsubscribe: 'Unsubscribe',
  legal: '18+ only. Not affiliated with or endorsed by any state or provincial gaming agency.',
} as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const longDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const https = (u: string | undefined) => !!u && /^https:\/\/[^\s"<>]+$/.test(u);

export function renderLeadEmail(i: LeadEmailInput): LeadEmail {
  if (!https(i.unsubscribeUrl)) throw new Error('lead email: no unsubscribe link — it must exist before any send');
  if (!i.postalAddress || i.postalAddress.trim().length < 10) throw new Error('lead email: no postal address — it must be in the footer before any send');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) throw new Error('lead email: bad date');
  if (i.numbers.length !== 6 || i.numbers.some(n => !/^\d{3}$/.test(n))) throw new Error('lead email: the board is six three-digit numbers');
  for (const [k, u] of [['imageUrl', i.imageUrl], ['freeGroupUrl', i.freeGroupUrl], ['todayUrl', i.todayUrl]] as const) if (!https(u)) throw new Error(`lead email: ${k} is not an https address`);
  const C = EMAIL_COPY;
  const date = longDate(i.date);
  const subject = C.subject.replace('{date}', date);
  const alt = C.alt.replace('{numbers}', i.numbers.join(', '));
  const proLinks = [https(i.proFacebookUrl) ? [C.proFacebook, i.proFacebookUrl as string] : null, https(i.proSiteUrl) ? [C.proSite, i.proSiteUrl as string] : null].filter(Boolean) as [string, string][];
  const proLine = C.pro.replace('{price}', PRO_PRICE_DISPLAY);
  const INK = '#15132E', NIGHT = '#1E1B4B', PAPER = '#F7F6FC', GOLD = '#FBBF24', LINK = '#6D28D9', SMALL = '#4A4863';
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(C.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};"><tr><td align="center" style="padding:0 12px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:20px 4px 12px;${font};font-size:17px;font-weight:700;color:${INK};">HitMaster ZK6</td></tr>
<tr><td style="background:${NIGHT};border-radius:16px 16px 0 0;padding:20px 20px 12px;${font};color:${PAPER};">
<h1 style="margin:0 0 4px;font-size:26px;line-height:32px;color:${PAPER};">${esc(C.h1)}</h1>
<p style="margin:0;font-size:16px;line-height:23px;color:${PAPER};">${esc(C.dateLine.replace('{date}', date))}</p>
</td></tr>
<tr><td style="background:#0A0A0F;padding:0;"><a href="${esc(i.todayUrl)}"><img src="${esc(i.imageUrl)}" width="560" alt="${esc(alt)}" style="display:block;width:100%;max-width:560px;height:auto;border:0;"></a></td></tr>
<tr><td style="background:${NIGHT};border-radius:0 0 16px 16px;padding:12px 20px 20px;${font};color:${PAPER};font-size:15px;line-height:22px;">
${i.setAt ? `<p style="margin:0 0 8px;color:${PAPER};">${esc(C.setLine.replace('{time}', i.setAt))}</p>` : ''}<p style="margin:0 0 8px;color:${PAPER};">${esc(C.body)}</p>
<p style="margin:0;"><a href="${esc(i.todayUrl)}" style="color:${GOLD};font-weight:700;">${esc(C.gradeLink)}</a></p>
</td></tr>
<tr><td style="padding:24px 4px 0;${font};color:${INK};">
<h2 style="margin:0 0 12px;font-size:20px;line-height:26px;color:${INK};">${esc(C.freeHeading)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${GOLD}" style="border-radius:14px;"><a href="${esc(i.freeGroupUrl)}" style="display:block;padding:16px 20px;${font};font-size:17px;font-weight:700;color:${INK};text-decoration:none;">${esc(C.freeGroup)}</a></td></tr></table>
${https(i.freeAccountUrl) ? `<p style="margin:12px 0 0;text-align:center;font-size:16px;"><a href="${esc(i.freeAccountUrl as string)}" style="color:${LINK};font-weight:700;">${esc(C.freeAccount)}</a></p>` : ''}
<p style="margin:10px 0 0;text-align:center;font-size:15px;line-height:22px;color:${SMALL};">${esc(C.freeNote)}</p>
</td></tr>
${proLinks.length ? `<tr><td style="padding:20px 4px 0;${font};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border:1px solid rgba(21,19,46,.18);border-radius:12px;padding:14px 16px;${font};font-size:15px;line-height:22px;color:${SMALL};">
${esc(proLine)} ${proLinks.map(([l, u]) => `<a href="${esc(u)}" style="color:${LINK};font-weight:700;white-space:nowrap;">${esc(l)}</a>`).join(' &middot; ')}
</td></tr></table></td></tr>` : ''}
<tr><td style="padding:24px 4px 0;${font};font-size:13px;line-height:19px;color:${SMALL};">
<p style="margin:0 0 10px;">${esc(C.definition)}</p>
<p style="margin:0 0 10px;">${esc(C.why)} <a href="${esc(i.unsubscribeUrl)}" style="color:${LINK};">${esc(C.unsubscribe)}</a></p>
<p style="margin:0 0 4px;">${esc(C.legal)}</p>
<p style="margin:0;">HitMaster ZK6 · ${esc(i.postalAddress.trim())}</p>
</td></tr>
</table></td></tr></table>
</body></html>
`;
  const text = [
    `${C.h1} — ${C.dateLine.replace('{date}', date)}`,
    i.numbers.join('   '),
    ...(i.setAt ? [C.setLine.replace('{time}', i.setAt)] : []),
    C.body, `${C.gradeLink}: ${i.todayUrl}`, '',
    `${C.freeHeading}`, `${C.freeGroup}: ${i.freeGroupUrl}`,
    ...(https(i.freeAccountUrl) ? [`${C.freeAccount}: ${i.freeAccountUrl}`] : []), C.freeNote, '',
    ...(proLinks.length ? [proLine, ...proLinks.map(([l, u]) => `${l}: ${u}`), ''] : []),
    C.definition, '', C.why, `${C.unsubscribe}: ${i.unsubscribeUrl}`, C.legal, `HitMaster ZK6 · ${i.postalAddress.trim()}`,
  ].join('\n');
  return { subject, preheader: C.preheader, html, text };
}

/** The default Pro door on Facebook (the official subscribe link, constants/proOffer.ts). */
export const DEFAULT_PRO_FACEBOOK_URL = SOCIAL_PRO_URL;
