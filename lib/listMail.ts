/**
 * MAIL-2 (Ledger 12/17 9:50 PM ET) — everything the list-mail function decides, as PURE code: who may be mailed, which email,
 * what it holds, and the one request body handed to the mail provider. No network, no clock, no secret in this file.
 * The function (supabase/functions/list-mail) runs a bundled copy: supabase/functions/_shared/listMail.gen.js
 * (`npm run build:list-mail`; a test fails when the copy is stale).
 *
 * The gates, all of them here so they can be tested:
 *   - only a row of the list that has not said stop, and whose consent sentence covers the email (consentKind, mayMail);
 *   - only from the list sender on news.; reply-to the help address;
 *   - only with the foot complete: unsubscribe link, email-settings link, postal address, the 18 and over line, and the
 *     one-click unsubscribe headers (footRefusal, sendBody);
 *   - "before the draw" only on a day today's board was up before the first draw (lateRefusal);
 *   - the caps are held in the database (list_mail_claim), mirrored in planRun.
 */
import { buildMail, mailLink, MAIL_ADULT_LINE, type Door, type Mail, type MailCtx, type MailFeature, type MailId, type Scored, type Stamped } from './mail1';
import { DAILY_SWITCH, MAIL1_ON, P1_SWITCH, pickFor, planRun, type DailyId, type Recipient, type Trigger } from './mail1Plan';
import { LIST_DAY_CAP, LIST_MAIL_HOST, REPLY_TO, SENDER_NAME, isListSender } from '../constants/mail';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { SOCIAL_PRO_URL } from '../constants/proOffer';
import { FREE_GROUP_URL } from '../constants/social';
import { STREAMS } from '../site/streams';
import { CONSENTS } from '../supabase/functions/_shared/webLead';
import { listUnsubscribeHeaders } from '../supabase/functions/_shared/leadLink';
import { FLASH, type Joined } from '../supabase/functions/_shared/proPrice';
import { saleSpots } from './opsAlerts';
import { GIFT_DAYS, GIFT_TOKEN, giftLink } from '../supabase/functions/_shared/giftLink';

export { DAILY_SWITCH, MAIL1_ON, P1_SWITCH, LIST_DAY_CAP };
export { ALERT_KINDS, alertBody, composeAlert, sampleAlert } from './opsAlerts';   // OPS-ALERTS-1: emails to the operator only
export const LIST_SENDER = `board@${LIST_MAIL_HOST}`;
export const TRIGGERS: readonly Trigger[] = ['pro_post', 'allday_post', 'evening_import', 'sunday_import'];
/** PRO2 tools that are live in the web app today (CTA-2): tracked numbers, and the number search in every state. An email about any other tool refuses to build. */
export const LIVE_FEATURES: readonly MailFeature[] = ['tracking', 'search_all'];
/** The two emails the console's test button may send, to the signed-in operator's own address and to nobody else. */
export const TEST_KINDS: readonly MailId[] = ['L1', 'F1', 'P1', 'T1'];

/** ROSTER-MAIL-1: the email to Facebook Pro subscribers who have not signed in to the app. Sent only by the operator's own press, never by a trigger. */
/** R2 (1:10 PM): the same, for accounts that asked for a link and never signed in. */
export const PRESS_MAILS: readonly MailId[] = ['R1', 'R2'];
/** A row of public.press_mail_people. `week` = this person can still start the free week now. */
export interface PressPerson { who: string; email: string; name: string | null; stand: 'go' | 'wait' | 'done'; week: boolean }
/** The first name as the roster holds it, or null ("Hi there,") for anything that does not read as one: a page name, an initial, an address. */
export function firstName(full: string | null | undefined): string | null {
  const w = (full ?? '').normalize('NFC').trim().split(/\s+/)[0] ?? '';
  return /^\p{L}[\p{L}'\u2019-]{1,19}$/u.test(w) && !/^(mr|mrs|ms|dr|the|facebook|hitmaster|unknown|user|member)$/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : null;
}
/** public.list_mail_tiles: today's boards with their scores. `allday` only once the public may see it; `cover` the moment it is stored (R1 covers every number). */
export interface Tiles { allday?: Scored[] | null; cover?: Scored[] | null; midday?: Scored[] | null; evening?: Scored[] | null }
const tilesOf = (t: Tiles | null | undefined) => ({ allday: t?.allday ?? undefined, midday: t?.midday ?? undefined, evening: t?.evening ?? undefined });
export function composePress(id: MailId, p: { name: string | null; week: boolean }, day: string, links: Links, postalAddress: string, tiles: Tiles | null = null): { mail: Mail } | { refusal: string } {
  if (!PRESS_MAILS.includes(id)) return { refusal: 'not one of the two' };
  const ctx = { ...ctxFor(testPerson('', id), { today: day }, links, postalAddress), firstName: firstName(p.name), proWeekOpen: p.week === true,
    today: tiles?.allday ? { numbers: tiles.allday.map(x => x.n), graded: false } : undefined, scores: { ...tilesOf(id === 'R2' ? { allday: tiles?.allday } : null), cover: id === 'R1' ? tiles?.cover ?? undefined : undefined } };
  let mail: Mail;
  try { mail = buildMail(id, ctx); } catch (e) { return { refusal: (e as Error).message.replace(/^MAIL-1 \w+: /, '') }; }
  const no = footRefusal(mail, links, postalAddress);
  return no ? { refusal: no } : { mail };
}

/**
 * GIFT-PRO-1, email G1: one gift link to the one address it was made for. The link carries the token after its #, so no server on the way is sent it,
 * and it stands on the button only: never in the subject, the preview line or the foot. Without the tiles the email goes out all the same.
 */
export function composeGift(days: number, token: string, day: string, links: Links, postalAddress: string, tiles: Tiles | null = null): { mail: Mail } | { refusal: string } {
  if (!(GIFT_DAYS as readonly number[]).includes(days) || !GIFT_TOKEN.test(token)) return { refusal: 'not a gift link' };
  const base = ctxFor(testPerson('', 'G1'), { today: day }, links, postalAddress);
  let mail: Mail;
  try { mail = buildMail('G1', { ...base, today: undefined, giftDays: days, scores: { cover: tiles?.cover ?? undefined }, urls: { ...base.urls, gift: giftLink(APP, token) } }); } catch (e) { return { refusal: (e as Error).message.replace(/^MAIL-1 \w+: /, '') }; }
  if (`${mail.subject}\n${mail.preheader}\n${mail.text.slice(0, 200)}`.includes(token)) return { refusal: 'the link is too near the preview line' };
  const no = footRefusal(mail, links, postalAddress);
  return no ? { refusal: no } : { mail };
}

/**
 * OPEN-TIMES-1 section 4: P1. `tiles` is public.list_mail_p1_data: all three boards, or null before they are open to Pro. The button is the app's plain
 * sign-in page, straight, with no token in it; the stop and settings links are this one email's own (leadLink.ts, the "R." kind).
 */
export function composeP1(day: string, tiles: Tiles | null, links: Links, postalAddress: string): { mail: Mail } | { refusal: string } {
  const { allday, midday, evening } = tiles ?? {};
  if (!allday || !midday || !evening) return { refusal: "today's three boards are not open to Pro yet" };
  const n = (xs: Scored[]) => xs.map(x => x.n), direct: Links = { ...links, go: door => DOORS[door] };
  const ctx: MailCtx = { ...ctxFor(testPerson('', 'P1'), { today: day, board_before: true }, direct, postalAddress), three: { allday: n(allday), midday: n(midday), evening: n(evening) }, scores: tilesOf(tiles) };
  let mail: Mail;
  try { mail = buildMail('P1', ctx); } catch (e) { return { refusal: (e as Error).message.replace(/^MAIL-1 \w+: /, '') }; }
  const no = footRefusal(mail, links, postalAddress);
  return no ? { refusal: no } : { mail };
}

/** PRO7-1: T1's switch. */
export const T1_SWITCH = 'mail_t1';
/**
 * PRO7-1: T1, the day before a 7-day offer week ends. `ends` = the moment it ends; `joined` = public.ops_roster_days(), for the places left at the flash price.
 * The button is the Facebook subscribe page itself, with no token in it; the stop and settings links are this one email's own.
 */
export function composeT1(day: string, ends: string, joined: readonly Joined[], links: Links, postalAddress: string): { mail: Mail } | { refusal: string } {
  const direct: Links = { ...links, go: door => DOORS[door] }, flashLeft = day <= FLASH.through ? Math.max(0, FLASH.members - saleSpots(joined)) : 0;
  let mail: Mail;
  try { mail = buildMail('T1', { ...ctxFor(testPerson('', 'T1'), { today: day }, direct, postalAddress), proWeekEnds: new Date(ends).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), flashLeft }); }
  catch (e) { return { refusal: (e as Error).message.replace(/^MAIL-1 \w+: /, '') }; }
  const no = footRefusal(mail, links, postalAddress);
  return no ? { refusal: no } : { mail };
}

/** The provider key ends on this day (Ledger 12/17 10:40 PM). The console says so from 30 days before. */
export const LIST_KEY_EXPIRES = '2027-12-18';
export const KEY_REMIND_DAYS = 30;
/** Days left, when the reminder is due (30 days before, and every day after the key has ended); otherwise null. */
export function keyReminder(todayISO: string): { days: number } | null {
  const days = Math.round((Date.parse(LIST_KEY_EXPIRES) - Date.parse(todayISO)) / 86_400_000);
  return Number.isFinite(days) && days <= KEY_REMIND_DAYS ? { days } : null;
}

/**
 * What the sentence under the form promised. 'daily' = one email a day. 'notice' = "we'll write when the daily board email starts", with or
 * without "one scored board" before it: L1 once, and nothing daily until a daily series starts (DAILY_STARTED) or the person picks daily or
 * weekly on the settings page. Unknown sentence = no mail.
 * L1-CONSENT-2 (the operator, 12/18 7:09 PM ET): the three 12/17 sentences did not name L1; he ruled them agreed to L1, with unsubscribe.
 */
/** Turns true only with a daily series switched on (L2 onward approved, a new ruling). Until then the 'notice' group gets L1 and nothing else. */
export const DAILY_STARTED = false;
const DAILY: readonly string[] = ['2026-12-15a', '2026-12-15b', 'login-2026-12-15a'];
/** The three sentences his ruling covers: L1 opens with the line that answers them. */
export const ASKED_TO_HEAR: readonly string[] = ['join-2026-12-17a', 'site-2026-12-17a', 'login-2026-12-17a'];
const NOTICE: readonly string[] = [...ASKED_TO_HEAR, 'site-2026-12-18a', 'join-2026-12-18a'];
export function consentKind(version: string | null | undefined): 'daily' | 'notice' | null {
  if (!version || !Object.hasOwn(CONSENTS, version)) return null;
  return DAILY.includes(version) ? 'daily' : NOTICE.includes(version) ? 'notice' : null;
}

/** One person of list_mail_run_data. The address is used for the one send and nowhere else. */
export interface Person {
  lead: number; email: string; cadence: 'daily' | 'weekly'; consent: string; chosen: boolean; stream: string | null; joined: string;
  last_click: string | null; ever: number; next_l: number; farewell_sent: boolean; next_b: number; hours_since_benefit: number | null; sent_today: number;
  member: boolean; home: string | null; pro: boolean; week_start: string | null; week_end: string | null; week_on: boolean; plays: number; tracked: number;
}
export interface RawStamp { n: string; match: null | { j: string; session: string; exact: boolean } }
export interface RunData {
  today: string; not_today?: boolean; sent_today?: number; pro_week_open?: boolean;
  board?: string[] | null; board_before?: boolean; yesterday?: RawStamp[] | null; midday_board?: string[] | null; evening_board?: string[] | null;
  yesterday_midday?: RawStamp[] | null; yesterday_evening?: RawStamp[] | null;
  tiles?: Tiles | null;
  pro_at?: string | null; middays?: Record<string, { number: string; date: string }>; people?: Person[];
}

const days = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
/** Why this person gets no email at all, or null. Said without the address. */
export function mayMail(p: Person, id: MailId, started: boolean = DAILY_STARTED): string | null {
  const k = consentKind(p.consent);
  if (!k) return 'no consent sentence on file';
  if (k === 'notice' && !p.chosen && !started) return id === 'L1' && p.ever === 0 ? null : 'agreed to one board, and the daily email has not started';
  if (k === 'notice' && !p.chosen && !(p.ever === 0 && (id === 'L1' || id === 'F1'))) return 'asked only to be told when it starts: one email, then their own choice';
  return null;
}

export function toRecipient(p: Person, day: string): Recipient {
  const weekDay = p.week_on && p.week_start ? days(day, p.week_start) + 1 : null;
  return {
    key: String(p.lead), kind: !p.member ? 'lead' : p.pro ? 'pro' : 'free', cadence: p.cadence, sentToday: p.sent_today,
    daysSinceClick: days(day, p.last_click ?? p.joined), nextL: p.next_l, farewellSent: p.farewell_sent,
    proWeekDay: weekDay, proWeekLastDay: !!p.week_on && !!p.week_end && days(p.week_end, day) <= 1,
    proWeekEndedYesterday: !p.week_on && !!p.week_end && days(day, p.week_end) === 1,
    hoursSinceBenefit: p.hours_since_benefit ?? 72, nextB: p.next_b, didSomething: p.plays > 0 || p.tracked > 0, trackedDrawn: false,
  };
}

const streamOf = (p: Person) => STREAMS.find(s => (p.home && s.code === p.home) || (!p.home && p.stream && s.slug === p.stream)) ?? null;
const nameOf = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
const stamp = (r: RawStamp): Stamped => ({ n: r.n, match: r.match ? { state: nameOf(r.match.j), draw: r.match.session === 'midday' ? 'Midday' : 'Evening', exact: r.match.exact } : null });
const six = (a: unknown): a is string[] => Array.isArray(a) && a.length === 6 && a.every(n => typeof n === 'string' && /^\d{3}$/.test(n));
/** The links of one email. `go` is the list function's own redirect (it notes the click, then sends the reader on); `unsubscribe` and `settings` are that person's signed links. */
export interface Links { unsubscribe: string; settings: string; go: (door: Door) => string }
/** Where each door leads. The redirect holds this same table: a link can only ever lead to one of these. */
const APP = `https://app.${SEARCH_SITE_HOST}`;
export const DOORS: Record<Door, string> = {
  signIn: `${APP}/sign-in`, app: `${APP}/home`, proSheet: `${APP}/paywall`, record: `https://${SEARCH_SITE_HOST}/record/`,
  freeGroup: FREE_GROUP_URL, proFacebook: SOCIAL_PRO_URL, track: `${APP}/numbers`, states: `${APP}/home`, search: `${APP}/check`, gift: `${APP}/gift`,
};
export const ANCHOR = `https://${SEARCH_SITE_HOST}/anchor.jpg`;

export function ctxFor(p: Person, d: RunData, links: Links, postalAddress: string): MailCtx {
  const st = streamOf(p), mid = st ? d.middays?.[st.code] : undefined;
  const three = six(d.board) && six(d.midday_board) && six(d.evening_board) && (p.pro || p.week_on) ? { allday: d.board, midday: d.midday_board, evening: d.evening_board } : undefined;
  const y3 = d.yesterday?.length === 6 && d.yesterday_midday?.length === 6 && d.yesterday_evening?.length === 6 && p.pro
    ? { allday: d.yesterday.map(stamp), midday: d.yesterday_midday.map(stamp), evening: d.yesterday_evening.map(stamp) } : undefined;
  const urls = Object.fromEntries((Object.keys(DOORS) as Door[]).map(k => [k, links.go(k)])) as Record<Door, string>;
  return {
    askedToHear: ASKED_TO_HEAR.includes(p.consent),
    date: d.today, boardBefore: d.board_before === true, state: st?.name ?? null,
    today: six(d.board) ? { numbers: d.board, graded: false } : undefined,
    scores: tilesOf(three ? d.tiles : { allday: d.tiles?.allday }),
    yesterday: d.yesterday?.length === 6 ? d.yesterday.map(stamp) : undefined,
    three, threeYesterday: y3,
    proOpen: !!d.pro_at && six(d.midday_board) && six(d.evening_board),
    midday: st && mid && /^\d{3}$/.test(mid.number) ? { code: st.code, number: mid.number, date: mid.date } : undefined,
    did: { plays: p.plays, tracked: p.tracked }, tracked: p.tracked, paused: 0,
    proWeekEnds: p.week_end ?? undefined,
    proWeekOpen: d.pro_week_open === true, features: LIVE_FEATURES,
    urls: { ...urls, unsubscribe: links.unsubscribe, settings: links.settings, anchor: ANCHOR },
    postalAddress, sender: LIST_SENDER,
  };
}

/** "Before the draw" is said only on a day today's board was up before the first draw. */
export function lateRefusal(m: Mail, boardBefore: boolean): string | null {
  return !boardBefore && /before the draw/i.test(`${m.subject}\n${m.preheader}\n${m.text}`) ? "today's board was not up before the first draw" : null;
}
/** The foot, checked on the finished email itself: both links, the address, the 18 and over line. */
export function footRefusal(m: Mail, links: Pick<Links, 'unsubscribe' | 'settings'>, postalAddress: string): string | null {
  // The exact link, as the builder writes it (with its two marks), in the text part and in the HTML part.
  const has = (u: string) => { const x = mailLink(u, m.id); return m.text.includes(x) && m.html.includes(`href="${x.replace(/&/g, '&amp;')}"`); };
  if (!/^https:\/\//.test(links.unsubscribe) || !has(links.unsubscribe)) return 'no unsubscribe link in the email';
  if (!/^https:\/\//.test(links.settings) || links.settings === links.unsubscribe || !has(links.settings)) return 'no email-settings link in the email';
  if (postalAddress.trim().length < 10 || !m.text.includes(postalAddress.trim())) return 'no postal address in the email';
  if (!m.text.includes(MAIL_ADULT_LINE) || !m.html.includes(MAIL_ADULT_LINE)) return 'no 18 and over line in the email';
  return null;
}

/** The ONE request body the function hands the mail provider. Throws unless it is list mail, from the list sender, to one address, with the foot and the one-click headers. */
export function sendBody(m: Mail, to: string, links: Pick<Links, 'unsubscribe' | 'settings'>, postalAddress: string, tag: string) {
  if (!isListSender(LIST_SENDER)) throw new Error('list mail: the sender is not on the list host');
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(to)) throw new Error('list mail: one address, and only one');
  const foot = footRefusal(m, links, postalAddress); if (foot) throw new Error(`list mail: ${foot}`);
  const headers = listUnsubscribeHeaders(links.unsubscribe);
  return {
    sender: { name: SENDER_NAME, email: LIST_SENDER }, to: [{ email: to }], replyTo: { email: REPLY_TO, name: SENDER_NAME },
    subject: m.subject, htmlContent: m.html, textContent: m.text, headers, tags: ['list', tag, m.id],
  };
}

export interface Planned { person: Person; id: MailId }
export interface RunPlan { sends: Planned[]; why: Record<string, number>; stopped: boolean; report: string[] }
/** One trigger's plan with only the switched-on emails: the rest of their series (L2 to L7, D1) is refused even while L1 is on. */
export const planDaily = (trigger: Trigger, day: string, d: RunData, on: readonly DailyId[]): RunPlan =>
  planFromData(trigger, day, d, { ...MAIL1_ON, L: on.includes('L1'), F1: on.includes('F1') }, on);
/** One trigger's plan, from the day's data: the trigger rules (planRun), then the consent gate. Counts only in the report; never an address. */
export function planFromData(trigger: Trigger, day: string, d: RunData, on = MAIL1_ON, only?: readonly MailId[]): RunPlan {
  const why: Record<string, number> = {}; const note = (w: string) => { why[w] = (why[w] ?? 0) + 1; };
  if (d.not_today || day !== d.today) return { sends: [], why, stopped: true, report: [`${trigger} for ${day} is not today (${d.today}): skipped, never sent late.`] };
  // The day rules (today only; the Sunday mail on a Sunday only) are planRun's. The 200 a day is NOT judged here: the database
  // holds that count under a lock (list_mail_claim), so every email past it is put on record as refused.
  const gate = planRun(trigger, day, d.today, [], 0, on);
  if (gate.stopped) return { sends: [], why, stopped: true, report: gate.report };
  const sends: Planned[] = [];
  for (const person of d.people ?? []) {
    const pick = pickFor(toRecipient(person, day), trigger, day, on);
    if (!pick.id) { note(pick.why ?? 'no email today'); continue; }
    if (only && !only.includes(pick.id)) { note(`${pick.id} is not turned on`); continue; }
    const no = mayMail(person, pick.id);
    if (no) note(no); else sends.push({ person, id: pick.id });
  }
  return { sends, why, stopped: false, report: [`${trigger} ${day}: ${sends.length} planned.`] };
}

/** One email, built and checked, or the reason it is not sent. */
export function compose(p: Person, id: MailId, d: RunData, links: Links, postalAddress: string): { mail: Mail } | { refusal: string } {
  let mail: Mail;
  try { mail = buildMail(id, ctxFor(p, d, links, postalAddress)); } catch (e) { return { refusal: (e as Error).message.replace(/^MAIL-1 \w+: /, '') }; }
  const no = lateRefusal(mail, d.board_before === true) ?? footRefusal(mail, links, postalAddress);
  return no ? { refusal: no } : { mail };
}

/** The operator's test: sample-free, today's real board, addressed as a lead (L1) or a Free member (F1). */
export function testPerson(email: string, kind: MailId): Person {
  return { lead: 0, email, cadence: 'daily', consent: '2026-12-15a', chosen: true, stream: null, joined: '2026-12-15', last_click: null, ever: 0, next_l: 1, farewell_sent: false, next_b: 1,
    hours_since_benefit: null, sent_today: 0, member: kind !== 'L1', home: null, pro: false, week_start: null, week_end: null, week_on: false, plays: 0, tracked: 0 };
}
