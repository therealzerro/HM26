/**
 * OPS-ALERTS-1 (Ledger 12/19 9:10 AM ET): the words of the emails to the OPERATOR. Pure: what the database handed over in, one email out.
 * The subject is read on a lock screen at work: never an address, a name or a gift's note in it, and never a number from a board. A member's address is in the body only.
 * Bundled into supabase/functions/_shared/listMail.gen.js (lib/listMail.ts re-exports it); sent by the function list-mail and by nothing else.
 */
import { FLASH, payingDays, type Joined } from '../supabase/functions/_shared/proPrice';
import { ALERT_TEXT } from '../constants/openTimes';
import { LIST_MAIL_HOST } from '../constants/mail';
import { HIDE, PREVIEW_PAD } from './mail1';

export const ALERT_KINDS = ['member', 'lead', 'pro', 'pro_end', 'gift', 'reels', 'boards', 'mail_failed', 'mail_cap', 'opening', 'digest'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export interface AlertItem {
  at: string; email?: string | null; states?: string[] | null; pro?: boolean | null; code?: string | null; page?: string | null; note?: string | null; given?: number | null; joined_days?: Joined[] | null;
  source?: string; /** PRO7-1: a 7-day offer week came before this paying Pro */ offer?: string | null; how?: string | null; back?: boolean; since?: string; ends?: string; why?: string | null; day?: string; said?: string | null; stage?: string | null; step?: number; stored?: number; missing?: string[]; pressed?: boolean;
  mail?: string; partly?: boolean; sent?: number; cap?: number; scope?: string; tier?: string;
}
export interface Digest {
  day: string; members: number; states: { s: string; n: number }[]; codes: { code: string; n: number }[]; leads: number; visits: number; pro_new: number; pro_end: number; gifts: number; stops: number; roster_new: number;
  total: number; pro: number; paying: number; given: number; joined_days: Joined[]; mail: { id: string; n: number }[]; alerts: number; unsent: number; held: { kind: AlertKind; n: number }[]; /** missing until 2026_12_19_pro7.sql */ pro7?: { started: number; ended: number; paying: number }; reels: number; posted: number; claims: number; trouble: AlertKind[];
}
export interface AlertMail { subject: string; /** what the inbox shows beside the subject: the first words of both parts */ preheader: string; text: string; html: string }
/** The provider's own limit a day, list mail and alerts together. */
const RELAY_CAP = 300;
const FOOT = "Sent by HitMaster's own checks, to you only. Each alert can be turned off in the console, under Settings, Switches.";

const ONE: Record<AlertKind, string> = { member: 'New member', lead: 'New list sign-up', pro: 'New paying Pro', pro_end: 'Pro ended', gift: 'Gift claimed', reels: 'Reels', boards: 'Boards', mail_failed: 'Email not sent', mail_cap: 'Email near the limit', opening: 'Board opening', digest: 'Today' };
const MANY: Record<AlertKind, string> = { member: 'new members', lead: 'new list sign-ups', pro: 'new paying Pro', pro_end: 'Pro ended', gift: 'gifts claimed', reels: 'reel problems', boards: 'board problems', mail_failed: 'emails not sent', mail_cap: 'email limits', opening: 'opening problems', digest: 'summaries' };
const BOARD: Record<string, string> = { allday: 'All-Day', midday: 'Midday', evening: 'Evening' };
const MAIL: Record<string, string> = { L1: 'the list email (L1)', P1: 'the 18 for Pro (P1)' };
const PAGE: Record<string, string> = { site_home: 'the site, home', site_today: 'the site, today', site_free: 'the site, free page', site_stream: 'the site, a state page', join: 'the join page', join_login: 'the log-in page' };
const ET = { timeZone: 'America/New_York' } as const;
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { ...ET, hour: 'numeric', minute: '2-digit' }) + ' ET';
const dated = (iso: string) => new Date(iso).toLocaleDateString('en-US', { ...ET, month: 'short', day: 'numeric', year: 'numeric' });
const weekday = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A state code or a link code may stand in a subject; anything else that arrives in its place may not. */
const safeState = (i: AlertItem) => (i.states ?? []).filter(s => /^[A-Z]{2}(?:,[A-Z]{2})*$/.test(s)).slice(0, 3).join(', ');
const safeCode = (i: AlertItem) => (i.code && /^[A-Za-z0-9_]{1,24}$/.test(i.code) ? i.code : '');
export const saleSpots = (days: readonly Joined[] | null | undefined): number => payingDays(days ?? []).reduce((n, d) => n + d.sale, 0);

type Line = [label: string, value: string];
function lines(kind: AlertKind, i: AlertItem): Line[] {
  const who: Line[] = i.email ? [['Email', i.email]] : [], from: Line = ['Came from', safeCode(i) || 'no link code'], state: Line = ['State', safeState(i) || 'not chosen'], when: Line = ['Time', clock(i.at)];
  switch (kind) {
    case 'member': return [...who, state, ['Has', i.pro ? 'Pro' : 'Free'], from, ...(i.page ? [['Signed up on', PAGE[i.page] ?? i.page] as Line] : []), when];
    case 'lead': return [...who, state, from, when];
    case 'pro': return [...who, ['How', `${i.source === 'facebook' ? 'Facebook' : i.source === 'pass' ? 'Web payment' : i.source ?? ''}${i.how ? `: ${i.how}` : ''}`], ...(i.back ? [['Before', 'Had paying Pro earlier'] as Line] : []), ...(i.offer === 'pro7' ? [['Source', 'pro7: had the 7 free days first'] as Line] : []),
      ...(i.source === 'facebook' ? [['Flash sale', `${saleSpots(i.joined_days)} of ${FLASH.members} spots counted on the roster`] as Line] : []), state, from, when];
    case 'pro_end': return [...who, ['How', i.how === 'roster' ? 'Not on the roster you uploaded' : i.how === 'hand' ? 'Ended by hand' : 'It ran out'], ...(i.since ? [['Pro since', dated(i.since)] as Line] : []), ...(i.ends ? [[Date.parse(i.ends) > Date.parse(i.at) ? 'Ends' : 'Ended', dated(i.ends)] as Line] : [])];
    case 'gift': return [...who, ['Your note', i.note || 'none'], ['Days', String(i.given ?? i.source ?? '')], ['Given by', 'you'], when];
    case 'reels': return i.why === 'late' ? [['What', i.pressed ? `The reel run did not finish by ${ALERT_TEXT.reels}` : `No reel run was started by ${ALERT_TEXT.reels}`], ['Missing', (i.missing ?? []).map(m => BOARD[m] ?? (m === 'verify' ? 'Match' : m === 'record' ? 'Track Record' : m)).join(', ')]] : [['What', 'The reel run failed'], ...(i.stage ? [['Stopped at', i.stage] as Line] : []), ['Why', i.said || 'It gave no reason'], when];
    case 'boards': return i.why === 'late' ? [['What', `${i.stored ?? 0} of today's 3 boards were stored by ${ALERT_TEXT.boards}`]] : [['What', 'The Daily Workflow stopped with a problem'], ...(i.step !== undefined && i.step !== null ? [['Steps finished', String(i.step)] as Line] : []), when];
    case 'mail_failed': return [['What', `${cap(MAIL[i.mail ?? ''] ?? 'An email')} ${i.partly ? 'went to some people only' : 'was not sent'}`], ['Why', ({ late: 'More than an hour late, so it was held back', refused: 'The mail service refused it', 'no answer': 'The mail service did not answer', lost: 'The send broke off', 'not ready': 'A mail setting is missing', 'not read': 'The database did not answer' } as Record<string, string>)[i.why ?? ''] ?? (i.why || 'It gave no reason')]];
    case 'mail_cap': return [['Sent today', `${i.sent} of ${i.cap}`], ['At the limit', 'the rest are not sent']];
    case 'opening': return [['Board', `${BOARD[i.scope ?? ''] ?? i.scope}, ${i.day ? weekday(i.day) : ''}`], ['For', i.tier === 'pro' ? 'Pro' : 'Free'], ['What', i.why === 'early' ? 'Can be seen before its time' : 'Did not open at its time'], ...(i.at ? [['Its time', clock(i.at)] as Line] : [])];
    default: return [];
  }
}
function single(kind: AlertKind, i: AlertItem): string {
  const tail = (...p: string[]) => [kind === 'pro' && i.back ? 'Pro is back' : ONE[kind], ...p.filter(Boolean)].join(' · ');
  switch (kind) {
    case 'member': case 'lead': return tail(safeState(i), safeCode(i) && `from ${safeCode(i)}`);
    case 'pro': return tail(i.source === 'facebook' ? 'Facebook' : 'Web', i.source === 'facebook' ? `flash sale ${saleSpots(i.joined_days)} of ${FLASH.members}` : '', i.offer === 'pro7' ? 'pro7' : '');
    case 'pro_end': return tail(i.how === 'roster' ? 'not on the roster' : i.how === 'hand' ? 'by hand' : 'ran out');
    case 'gift': return tail(i.given ? `${i.given} days` : '');
    case 'reels': return tail(i.why === 'late' ? `not finished by ${ALERT_TEXT.reels}` : 'the run failed');
    case 'boards': return tail(i.why === 'late' ? `not stored by ${ALERT_TEXT.boards}` : 'the Daily Workflow failed');
    case 'mail_failed': return tail(i.mail && MAIL[i.mail] ? i.mail : '');
    case 'mail_cap': return tail(`${i.sent} of ${i.cap}`);
    case 'opening': return tail(`${BOARD[i.scope ?? ''] ?? ''} ${i.tier === 'pro' ? 'Pro' : 'Free'}`, i.why === 'early' ? 'seen early' : 'not open');
    default: return tail();
  }
}
/** The preview line: the useful facts, never an address, a name or a gift's note. */
function previewOf(kind: AlertKind, items: readonly AlertItem[], d: Digest | null, span: number): string {
  if (d) return `${d.members} new · ${d.pro_new} Pro · ${d.pro_end} ended · mail ${d.mail.reduce((n, m) => n + m.n, 0) + d.alerts}/${RELAY_CAP}`;
  const i = items[items.length - 1], at = i.at ? clock(i.at).replace(/ ET$/, '') : '', join = (...p: string[]) => p.filter(Boolean).join(' · ');
  if (items.length > 1) return join(`${items.length} ${MANY[kind]}`, `in ${span} min`, at && `newest ${at}`);
  const state = safeState(i) || 'no state yet', from = safeCode(i) ? `from ${safeCode(i)}` : 'no link code';
  switch (kind) {
    case 'member': return join(state, i.pro ? 'Pro' : 'Free', from, at);
    case 'lead': return join(state, from, at);
    case 'pro': return join(i.source === 'facebook' ? 'Facebook' : 'Web', state, from, at);
    case 'pro_end': return join(i.how === 'roster' ? 'Not on the roster you uploaded' : i.how === 'hand' ? 'Ended by hand' : 'It ran out', i.ends ? `${Date.parse(i.ends) > Date.parse(i.at) ? 'ends' : 'ended'} ${dated(i.ends)}` : '');
    case 'gift': return join(`${i.given ?? ''} days of Pro`.trim(), state, at);
    case 'mail_cap': return `${i.sent} of ${i.cap} emails sent today. At the limit the rest are not sent.`;
    case 'opening': return `${BOARD[i.scope ?? ''] ?? 'A board'} for ${i.tier === 'pro' ? 'Pro' : 'Free'} ${i.why === 'early' ? 'can be seen before its time' : 'did not open at its time'}`;
    default: return lines(kind, i)[0]?.[1] ?? ONE[kind];   // trouble: its first fact
  }
}
const list = (a: string[]) => (a.length ? a.join(', ') : 'none');
function digestParts(d: Digest, keyDays: number | null): { subject: string; parts: { title: string; rows: Line[] }[] } {
  const need = [...(d.claims ? [`${d.claims} Pro ${d.claims === 1 ? 'request waits' : 'requests wait'} for you`] : []), ...d.trouble.map(k => `${cap(MANY[k])} today`), ...(d.unsent ? [`${d.unsent} of these alerts may not have reached you`] : []), ...(keyDays !== null ? [`The mail key ends in ${keyDays} days`] : [])];
  return { subject: `${weekday(d.day)} · ${d.members} new ${d.members === 1 ? 'member' : 'members'}, ${d.pro_new} new Pro`, parts: [
    { title: 'Today', rows: [['New members', String(d.members)], ...(d.members ? [['States', list(d.states.map(x => `${x.s} ${x.n}`))] as Line] : []), ['New list sign-ups', String(d.leads)], ['Came from', list(d.codes.map(x => `${x.code} ${x.n}`))], ['Members who came by', String(d.visits)], ['New paying Pro', String(d.pro_new)],
      ...(d.roster_new ? [['New on the roster, not signed in yet', String(d.roster_new)] as Line] : []), ...(d.pro7 && d.pro7.started + d.pro7.ended + d.pro7.paying ? [['7 free days (PRO7)', `${d.pro7.started} started, ${d.pro7.ended} ended, ${d.pro7.paying} now paying`] as Line] : []), ['Pro ended', String(d.pro_end)], ['Gifts claimed', String(d.gifts)], ['Left the list', String(d.stops)]] },
    { title: 'Totals', rows: [['Members', String(d.total)], ['Free', String(d.total - d.pro)], ['Pro', `${d.pro} (${d.paying} paying, ${d.given} given by you, ${d.pro - d.paying - d.given} on a free week or month)`], ['Flash sale spots left', `${Math.max(0, FLASH.members - saleSpots(d.joined_days))} of ${FLASH.members}`]] },
    { title: 'Email', rows: [...d.mail.map(m => [m.id, String(m.n)] as Line), ['To members, of 200', String(d.mail.reduce((n, m) => n + m.n, 0))], ['Alerts to you, of 30', String(d.alerts)], ...d.held.map(h => [`Held for this email: ${MANY[h.kind]}`, String(h.n)] as Line)] },
    { title: 'Content', rows: [['Reels made', String(d.reels)], ['Marked posted', String(d.posted)]] },
    { title: 'For tomorrow', rows: need.length ? need.map(n => ['•', n] as Line) : [['•', 'Nothing waits for you.']] }] };
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** null = not built: no console address, nothing to say, or a subject that would show something private. */
export function composeAlert(kind: AlertKind, items: readonly AlertItem[], digest: Digest | null, o: { console: string; test?: boolean; keyDays?: number | null }): AlertMail | null {
  if (!/^https:\/\/[^\s"<>]+$/.test(o.console) || !ALERT_KINDS.includes(kind) || (kind === 'digest' ? !digest : !items.length)) return null;
  const dg = kind === 'digest' ? digestParts(digest!, o.keyDays ?? null) : null;
  const span = items.length > 1 ? Math.max(1, Math.round((Date.parse(items[items.length - 1].at) - Date.parse(items[0].at)) / 60_000)) : 0;
  const what = dg ? dg.subject : items.length > 1 ? `${items.length} ${MANY[kind]} in ${span} min, details inside` : single(kind, items[0]);
  const subject = `HitMaster · ${o.test ? 'Test · ' : ''}${what}`;
  if (subject.includes('@') || items.some(i => (i.note && i.note.length > 2 && subject.includes(i.note)) || (i.email && subject.includes(i.email.split('@')[0]) && i.email.split('@')[0].length > 3))) return null;
  const parts = dg ? dg.parts : items.map(i => ({ title: items.length > 1 ? single(kind, i) : what, rows: lines(kind, i) }));
  const preheader = previewOf(kind, items, digest && dg ? digest : null, span);
  if (/@|https?:|\[/i.test(preheader) || items.some(i => i.note && i.note.length > 2 && preheader.includes(i.note))) return null;
  const text = [preheader, '', ...(o.test ? ['This is a test, with made-up rows.', ''] : []), ...parts.flatMap(p => [p.title, ...p.rows.map(([a, b]) => (a === '•' ? `• ${b}` : `${a}: ${b}`)), '']), FOOT, '', 'Open in the console:', o.console].join('\n');
  const f = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const T = (inner: string, a = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${a}>${inner}</table>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head><body style="margin:0;background:#F7F6FC"><div style="${HIDE}">${esc(preheader)}</div><div aria-hidden="true" style="${HIDE}">${PREVIEW_PAD}</div>${T(`<tr><td align="center" style="padding:16px 12px">${T(
    `${o.test ? `<tr><td style="${f};font-size:15px;color:#4A4863;padding:0 0 12px">This is a test, with made-up rows.</td></tr>` : ''}${parts.map(p => `<tr><td style="padding:0 0 12px">${T(
      `<tr><td colspan="2" bgcolor="#1E1B4B" style="${f};font-size:17px;font-weight:700;color:#FFFFFF;background:#1E1B4B;padding:12px 14px">${esc(p.title)}</td></tr>${p.rows.map(([a, b]) => (a === '•' ? `<tr><td colspan="2" bgcolor="#FFFFFF" style="${f};font-size:16px;line-height:22px;color:#15132E;background:#FFFFFF;padding:9px 14px;border-top:1px solid #E6E3F4">${esc(b)}</td></tr>`
        : `<tr><td width="42%" valign="top" bgcolor="#FFFFFF" style="${f};font-size:15px;line-height:22px;color:#4A4863;background:#FFFFFF;padding:9px 6px 9px 14px;border-top:1px solid #E6E3F4">${esc(a)}</td><td valign="top" bgcolor="#FFFFFF" style="${f};font-size:16px;line-height:22px;font-weight:600;color:#15132E;background:#FFFFFF;padding:9px 14px 9px 6px;border-top:1px solid #E6E3F4;word-break:break-word">${esc(b)}</td></tr>`)).join('')}`)}</td></tr>`).join('')}
    <tr><td align="center" style="padding:6px 0 10px"><a href="${esc(o.console)}" style="${f};display:block;font-size:17px;font-weight:700;color:#FFFFFF;background:#6D28D9;border-radius:10px;padding:14px;text-decoration:none">Open in the console</a></td></tr>
    <tr><td style="${f};font-size:14px;line-height:20px;color:#4A4863;padding:4px 0 0">${esc(FOOT)}</td></tr>`, ' style="max-width:560px"')}</td></tr>`)}</body></html>`;
  return { subject, preheader, text, html };
}
export const alertBody = (m: AlertMail, to: string, kind: AlertKind) => ({ sender: { name: 'HitMaster alerts', email: `board@${LIST_MAIL_HOST}` }, to: [{ email: to }], subject: m.subject, htmlContent: m.html, textContent: m.text, tags: [`ops-${kind}`] });

/** Made-up rows, for his own test and the pictures. */
export function sampleAlert(kind: AlertKind, now: string): { items: AlertItem[]; digest: Digest | null } {
  const day = new Date(now).toLocaleDateString('en-CA', ET), joined_days = [{ day: FLASH.from, price: null, n: 2 }, { day: '2026-12-19', price: null, n: 1 }], who = { at: now, email: 'sample.member@example.com', states: ['GA'], code: 'afw1219' };
  const items: Record<AlertKind, AlertItem> = { member: { ...who, pro: false, page: 'join' }, lead: who, pro: { ...who, source: 'facebook', how: 'roster match at sign-in', joined_days }, pro_end: { ...who, source: 'facebook', how: 'roster', since: '2026-11-02T15:00:00Z', ends: new Date(Date.parse(now) + 7 * 864e5).toISOString() },
    gift: { ...who, note: 'for a friend', given: 30 }, reels: { at: now, why: 'late', day, missing: ['evening', 'record'], pressed: true }, boards: { at: now, why: 'late', day, stored: 2 }, mail_failed: { at: now, mail: 'L1', why: 'refused' }, mail_cap: { at: now, sent: 160, cap: 200 }, opening: { at: now, why: 'shut', day, scope: 'midday', tier: 'free' }, digest: { at: now } };
  return { items: [items[kind]], digest: kind !== 'digest' ? null : { day, members: 4, states: [{ s: 'GA', n: 2 }, { s: 'FL', n: 1 }, { s: 'OH', n: 1 }], codes: [{ code: 'afw1219', n: 3 }, { code: 'mpw1219', n: 1 }], leads: 2, visits: 21, pro_new: 1, pro_end: 0, gifts: 1, stops: 0, roster_new: 1,
    total: 58, pro: 20, paying: 3, given: 2, joined_days, mail: [{ id: 'G1', n: 1 }, { id: 'L1', n: 6 }], alerts: 9, unsent: 0, held: [], reels: 11, posted: 8, claims: 1, trouble: [] } };
}
