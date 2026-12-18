/**
 * MAIL-1 — the email set (Ledger 12/15 8:16 PM ET, "ORDER MAIL-1"). FILES ONLY: PURE builders. Nothing here sends, and nothing in
 * the repo sends these. Gates before any send (unchanged): a list sender on LIST_MAIL_HOST with its own approval, the postal address,
 * unsubscribe and delete working, the real domain, the operator's go. Every build THROWS without an
 * unsubscribe link, an email-settings link and a postal address (the same rule as the welcome email's builder).
 *
 * Copy is Ledger's, word for word, except the lines changed in COPY_CHANGES (each with its reason). Voice: the public site's
 * (MKT-108 R-4): checked with site/lint.ts in __tests__/mail1.test.ts.
 */
import { PRO_PRICE_DISPLAY, PRO_PRICE_USD } from '../constants/proOffer';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { MEMBER_COPY } from '../constants/memberCopy';
import { accountsFor, publicAccounts } from '../constants/social';
import { LIST_MAIL_HOST, isListSender } from '../constants/mail';
import { LADDER, PRO_LADDER_LINES } from '../constants/ladder';

export type MailGroup = 'L' | 'F' | 'B' | 'W' | 'P' | 'N' | 'R';
export type MailId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7' | 'D1' | 'F1' | 'N1' | 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'W1' | 'W3' | 'W5' | 'W7' | 'W8' | 'P1' | 'P2' | 'R1' | 'R2';
/** PRO2 tools an email talks about. An email that needs one refuses to build until the caller says it is live. */
export type MailFeature = 'tracking' | 'search_all' | 'my_states' | 'history_tools' | 'checklist';
export type Door = 'signIn' | 'app' | 'proSheet' | 'record' | 'freeGroup' | 'proFacebook' | 'track' | 'states' | 'search';

/** One stamped number of a graded board. */
export interface Stamped { n: string; match: null | { state: string; draw: string; exact: boolean } }
export interface WeekRow { day: string; boards: number; matches: { state: string; draw: string; n: string; exact: boolean }[] }

export interface MailCtx {
  /** The send day, YYYY-MM-DD, Eastern. */
  date: string;
  /** The member's state's name, when known; otherwise the fallback line is used. */
  state?: string | null;
  /** Today's All-Day board in posted order, and whether its day is fully graded. */
  today?: { numbers: string[]; graded: boolean };
  /** Yesterday's All-Day board, each number stamped. */
  yesterday?: Stamped[];
  /** Pro's three boards today (P1, W1). */
  three?: { allday: string[]; midday: string[]; evening: string[] };
  /** Yesterday's three, stamped (P1). */
  threeYesterday?: { allday: Stamped[]; midday: Stamped[]; evening: Stamped[] };
  /** When Midday and Evening went up to Pro today, and when the Midday board opened to Free, as shown on the board ("8:30 AM"). */
  proAt?: string; freeAt?: string;
  /** Today's Midday board (B1). */
  middayToday?: string[];
  /** CTA-2 item 7: the reader's state's latest midday number, for the daily subject. Left out when the state has none on file. */
  midday?: { code: string; number: string; date: string };
  /** B mail is tied to something the member did: their own counts for the last 7 days. With nothing done there is no mail. */
  did?: { plays: number; tracked: number };
  /** N1: the tracked number, and the draw it was drawn in. */
  drawn?: { n: string; as: string; state: string; draw: string; date: string };
  tracked?: number; paused?: number;
  /** Pro week: its end, YYYY-MM-DD (Eastern), and the steps done of 5 (W1). */
  proWeekEnds?: string; stepsDone?: number;
  /** P2: one row per day of the member's week; their tracked numbers that were drawn; states followed. */
  /** R1: the first name on the roster, when it is one (lib/listMail.ts firstName). */
  firstName?: string | null;
  week?: WeekRow[]; theirDrawn?: string[]; statesFollowed?: string[];
  /** The operator's Pro week window is open now (public.pro_week_window). L5 and L7's line exist only then. */
  proWeekOpen?: boolean;
  /** PRO2 tools that are live. */
  features?: readonly MailFeature[];
  urls: Record<Door, string> & { unsubscribe: string; settings: string; anchor: string };
  postalAddress: string;
  /** The From address. Must sit on LIST_MAIL_HOST. */
  sender: string;
}
export interface Mail { id: MailId; group: MailGroup; subject: string; preheader: string; html: string; text: string }

const CENTS = Math.round((PRO_PRICE_USD * 100) / 30);
export const MAIL1_TOKENS = { price: PRO_PRICE_DISPLAY, cents: String(CENTS) } as const;

/**
 * The lines changed from Ledger's text, and why (reported on the channel). Everything else is as written.
 */
export const COPY_CHANGES = [
  { id: 'R1', was: "Every state's results in one place, your state first.", now: "Every state's results in one place. Choose your state and it comes first.", why: 'True only once the member has chosen a state; someone who never signed in has none.' },
  { id: 'W3, W5', was: 'Day 3 of 7: … / Day 5 of 7: …', now: 'Your Pro week: …', why: 'PRO-WEEK-1 (12/16 10:18 PM): dates, never a countdown.' },
  { id: 'W7', was: 'Your Pro week ends tonight', now: 'Your Pro week ends tomorrow', why: 'The built week ends 7 x 24 h after first sign-in (PRO2 Phase 0 Q2 open); W7 goes the day before the end date, the same day as the app\'s card.' },
  { id: 'F1, B1', was: '8:30 / 8:30 this morning', now: '{proAt}, the time on the board', why: 'A fixed time is untrue on a late day. The time comes from the board.' },
  { id: 'L5, L7', was: 'Your first week is Pro. No card.', now: 'sent / shown only while the offer window is open', why: 'True only while PRO-WEEK-1\'s window is open.' },
  { id: 'L4, B2, B3, B4, B5, W1, W3, W5', was: 'as written', now: 'built, but refuse to build until their PRO2 tool is live', why: 'Tracking, search across states, six states and history tools are not built yet (PRO2 Phase 0).' },
  { id: 'L3', was: 'Pick a state. / Pick your state', now: 'Choose a state. / Choose your state', why: 'The site word list bans "pick" (it reads as "daily picks").' },
  { id: 'B6', was: 'About {cents} cents a day', now: `About ${CENTS} cents a day`, why: 'No cents line existed; it is worked out from PRO_PRICE_USD / 30.' },
] as const;

type Block =
  | { k: 'lead' }                           // n1 + five covered tiles (or the full graded board)
  | { k: 'today' }                          // today's six
  | { k: 'yesterday' }                      // yesterday's six with stamps
  | { k: 'three' } | { k: 'threeYesterday' }
  | { k: 'midday' }
  | { k: 'p'; t: string }                   // a paragraph (tokens allowed)
  | { k: 'list'; items: string[] }
  | { k: 'steps' }                          // "{n} of 5 done" + the open steps as links
  | { k: 'week' } | { k: 'theirs' }
  | { k: 'result' }                         // the state's latest midday number, with its date
  | { k: 'did' }                            // what the member did this week, first in every B mail
  | { k: 'drawn' }                          // N1: the draw of a tracked number
  | { k: 'paused' };                        // B mail's first line when {paused} > 0
interface Def {
  id: MailId; group: MailGroup; subject: string; pre: string; h1?: string; blocks: Block[];
  button: [string, Door]; /** Lines under the button. */ after?: readonly string[]; second?: [string, Door]; needs?: MailFeature[]; proWeekOnly?: true; stateFallback?: { subject?: string; button?: string };
  /** The daily subject (CTA-2 item 7), used when the state's midday number is in hand and no older than yesterday. */
  daily?: string;
}

const LEAD_SECOND: [string, Door] = ['Prefer Facebook? Join the Free group.', 'freeGroup'];
const B_DOORS = { button: ['See Pro', 'proSheet'] as [string, Door], second: ['Subscribe on Facebook', 'proFacebook'] as [string, Door] };
const DRAWN_LINE = 'This shows what was drawn. It does not show what will be drawn.';

export const MAIL1: readonly Def[] = [
  // GROUP L: gave an email, no account.
  { id: 'L1', group: 'L', subject: "Today's board is up. One number is open.", pre: 'The other five open when you log in. Free.',
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Six signals, posted before the draw. You are looking at one. Log in and the cover comes off the rest.' }, { k: 'p', t: 'No card.' }],
    button: ["Open today's six", 'signIn'], second: LEAD_SECOND },
  { id: 'L2', group: 'L', subject: "Yesterday's board, graded in the open", pre: 'Every match and every miss. Nothing edited.',
    blocks: [{ k: 'yesterday' }, { k: 'p', t: "We post first. We grade after. Today's board is up now, and one number is open:" }, { k: 'lead' }],
    button: ["Open today's six", 'signIn'], second: LEAD_SECOND },
  { id: 'L3', group: 'L', subject: '{state} results, the way you already read them', pre: 'Midday and Evening, by date. Free in the web app.',
    stateFallback: { subject: "Your state's results, the way you already read them", button: 'Choose your state' },
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Choose a state. See each draw as a block. Go back by date. Trace any number across every state.' }],
    button: ['Open {state}', 'signIn'], second: LEAD_SECOND },
  { id: 'L4', group: 'L', subject: 'Give us three numbers', pre: 'We check every draw for them. You just look.', needs: ['tracking'],
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Save the numbers you follow. Each time one is drawn in your state, it is waiting for you when you log in. Three numbers free.' }, { k: 'p', t: DRAWN_LINE }],
    button: ['Track my numbers', 'signIn'], second: LEAD_SECOND },
  { id: 'L5', group: 'L', subject: 'Your first week is Pro. No card.', pre: 'All three boards, before the draw, for seven days.', proWeekOnly: true,
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Log in once and your Pro week starts: three boards a day, every state, full history. On day eight you keep the free side. Nothing to cancel.' }],
    button: ['Start my Pro week', 'signIn'], second: LEAD_SECOND },
  { id: 'L6', group: 'L', subject: 'How a board gets graded', pre: 'Posted before the draw. Checked after. On the record.',
    blocks: [{ k: 'list', items: ['1. Six signals are posted each day.', '2. After each draw, every number is checked against what was drawn.', '3. Each number is stamped match or no match, and the stamp stays on the record.'] }, { k: 'p', t: "Today's board:" }, { k: 'lead' }],
    button: ['See it for yourself', 'signIn'], second: LEAD_SECOND },
  { id: 'L7', group: 'L', subject: 'You asked for the board. Here is all of it.', pre: 'Free and Pro, side by side.',
    blocks: [{ k: 'lead' }, { k: 'p', t: 'FREE: the All-Day six each morning, results for your state, three tracked numbers, the last 7 days of your own log.' }, { k: 'p', t: `PRO, {price}: your whole log, up to ${LADDER.trackedPro} tracked numbers in any state, search in every state with the full history, and all three boards before the draw.` }, { k: 'p', t: '§PROWEEK Your first week is Pro. No card.' }],
    button: ['Log in free', 'signIn'], second: LEAD_SECOND },
  // After the first seven (CTA-2 item 7): Tuesday and Friday. "Today's board is up", not "six inside": a lead's mail shows one of the six.
  { id: 'D1', group: 'L', subject: "Today's board is up. One number is open.", pre: 'The other five open when you log in. Free.', daily: "{ST}: {midday} midday. Today's board is up.",
    blocks: [{ k: 'result' }, { k: 'lead' }], button: ["Open today's six", 'signIn'], second: LEAD_SECOND },
  // GROUP F: Free members.
  { id: 'F1', group: 'F', subject: 'All-Day board, {weekday} {date}', pre: 'Six signals, posted before the draw.', daily: "{ST}: {midday} midday. Today's six inside.",
    blocks: [{ k: 'result' }, { k: 'today' }, { k: 'p', t: "Yesterday's six:" }, { k: 'yesterday' }, { k: 'p', t: 'Midday and Evening opened to Pro at {proAt} this morning.' }],
    button: ['Open the app', 'app'] },
  // CTA-2 item 7, "Tell me when my number draws", by email. Sells nothing. The subject holds no number.
  { id: 'N1', group: 'N', subject: 'A number you track was drawn', pre: 'The state, the draw and the date are inside.', needs: ['tracking'],
    blocks: [{ k: 'drawn' }, { k: 'p', t: DRAWN_LINE }], button: ['Open my numbers', 'track'] },
  // BENEFIT MAIL (Free): at most every 72 hours after the evening import, and only to a member who did something (CTA-2 item 7).
  { id: 'B1', group: 'B', subject: 'Two boards went up this morning without you', pre: 'Pro read them at {proAt}. They opened to you later.',
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'midday' }, { k: 'p', t: 'Opened to Pro at {proAt}. Opened to Free at {freeAt}. Same six signals for everyone. Pro stops waiting.' }], ...B_DOORS },
  { id: 'B2', group: 'B', subject: 'Three numbers is a start', pre: 'Pro tracks every number you follow, in every state.', needs: ['tracking'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: `{tracked} of ${LADDER.trackedFree} in use.` }, { k: 'p', t: 'With Pro, every number you follow is checked against every draw in every state, and waits for you when you log in. For example: "Drawn: Ohio Evening, Dec 14, any order."' }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B3', group: 'B', subject: 'One number. Every state. Back to April 9.', pre: 'Pro search does not stop at your state line.', needs: ['search_all'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: `Free: search your own state, the last ${LADDER.searchDays} days. Pro: every state, back to April 9, by state, draw and date.` }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B4', group: 'B', subject: 'Six states on one sheet', pre: 'Follow where you play and where your people play.', needs: ['my_states'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: 'Pro follows up to six states and puts their results on one daily sheet. Free follows one.' }], ...B_DOORS },
  { id: 'B5', group: 'B', subject: 'The whole calendar, yours to print', pre: 'Full history, calendar, print and download.', needs: ['history_tools'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: "Pro keeps every month back to April 9 on the calendar, with a print view and a download of a state's month. Free keeps 30 days." }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B6', group: 'B', subject: 'Pro is {price}', pre: 'About {cents} cents a day. Both doors inside.',
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'list', items: PRO_LADDER_LINES.map(l => `${l}.`.replace('an alert here', 'an alert in the app')) }, { k: 'p', t: '{price}. About {cents} cents a day.' }],
    button: ['Go Pro in the app', 'proSheet'], second: ['Go Pro on Facebook', 'proFacebook'] },
  // GROUP W: Pro week guide (replaces B mail while it runs).
  { id: 'W1', group: 'W', subject: 'Your Pro week started', pre: 'Seven days. No card. Here is where to begin.', needs: ['checklist', 'tracking'],
    blocks: [{ k: 'steps' }, { k: 'p', t: "Today's three boards:" }, { k: 'three' }], button: ['Track a number', 'track'] },
  { id: 'W3', group: 'W', subject: 'Your Pro week: follow a second state', pre: 'One state on your sheet now. Pro holds six.', needs: ['my_states'],
    blocks: [{ k: 'p', t: 'Your daily sheet has one state. With Pro it can hold six, all on one sheet.' }], button: ['Add a state', 'states'] },
  { id: 'W5', group: 'W', subject: 'Your Pro week: search every state', pre: 'One number, every state, back to April 9.', needs: ['search_all'],
    blocks: [{ k: 'p', t: 'Try one now: type any three digits and see every draw of them, in every state, back to April 9.' }, { k: 'p', t: DRAWN_LINE }], button: ['Search a number', 'search'] },
  { id: 'W7', group: 'W', subject: 'Your Pro week ends tomorrow', pre: 'Nothing is deleted. Here is what pauses.',
    blocks: [{ k: 'p', t: 'Your Pro week ends {endDate}. What stays: the All-Day six each morning, results for your state, three tracked numbers.' }, { k: 'p', t: 'What pauses: Midday and Evening before the draw, every other state, tracked numbers past three ({tracked} in use).' }, { k: 'p', t: 'Pro is {price}.' }],
    button: ['Keep Pro', 'proSheet'], second: ['Keep Pro on Facebook', 'proFacebook'] },
  { id: 'W8', group: 'W', subject: 'Your Pro week ended. Your work is safe.', pre: '{paused} tracked numbers are paused, not gone.',
    blocks: [{ k: 'p', t: 'What stays: the All-Day six each morning, results for your state, three tracked numbers.' }, { k: 'p', t: 'What is paused: Midday and Evening before the draw, every other state, {paused} tracked numbers.' }],
    button: ['Keep Pro', 'proSheet'], second: ['Keep Pro on Facebook', 'proFacebook'] },
  // GROUP P: Pro members. No selling in either.
  { id: 'P1', group: 'P', subject: "Today's three boards, {weekday} {date}", pre: 'All-Day, Midday and Evening. Before the draw.',
    blocks: [{ k: 'three' }, { k: 'p', t: "Yesterday's three:" }, { k: 'threeYesterday' }], button: ['Open the app', 'app'] },
  { id: 'P2', group: 'P', subject: 'Your week on the record', pre: 'Seven days. Every board. Every match and miss.',
    blocks: [{ k: 'week' }, { k: 'theirs' }], button: ['Open the record', 'record'], second: ['The full public record', 'record'] },
  // GROUP R (ROSTER-MAIL-1, Ledger 12/18 12:58 PM): a Facebook Pro subscriber who has not signed in to the app. No price, no selling: they already pay.
  { id: 'R1', group: 'R', subject: 'Your HitMaster Pro now works in the app', pre: 'Sign in with the email on your Facebook subscription.',
    blocks: [{ k: 'p', t: 'Hi {first},' }, { k: 'p', t: "You're a HitMaster Pro member through Facebook. Your Pro now opens the HitMaster web app, and it does far more than the group can." }, { k: 'p', t: 'In the app, with your Pro:' },
      { k: 'list', items: ["Boards the moment they're stored. No waiting for a Facebook post.", 'All 18 signals across Midday, Evening and All-Day, each with its ZK6 score and the four measures behind it.',
        "Every state's results in one place. Choose your state and it comes first.", `Track up to ${LADDER.trackedPro} numbers and see when each one is drawn.`, 'Log your own plays and see your week.',
        'Every board graded, every match marked, every miss on the record.', "Look up any number's history."] },
      { k: 'p', t: 'Sign in with this email address, the one on your Facebook subscription, and Pro turns on by itself.' }],
    button: ['Open the app', 'signIn'],
    after: ['If you see Free after you sign in, tap "I subscribed on Facebook" in your account and we\'ll match it by hand.', 'Nothing changes with your subscription. It stays on Facebook.'] },
  // R2 (Ledger 12/18 1:10 PM): asked for a sign-in link and never signed in. The free-week line shows only while this person can still start it.
  { id: 'R2', group: 'R', subject: 'Finish signing in to HitMaster', pre: "Here's a fresh start.",
    blocks: [{ k: 'p', t: 'Hi there,' }, { k: 'p', t: "You asked to sign in to HitMaster, but the link didn't get used. Links can arrive late with some email providers, so here's a fresh start." },
      { k: 'p', t: "Tap the button and we'll send a new sign-in link to this address." }, { k: 'p', t: "Inside: today's six, every state's results, and your own record." },
      { k: 'p', t: '§PROWEEK 7 days of Pro free. No card. Ends by itself.' }],
    button: ['Sign me in', 'signIn'] },
];

/** MAIL-2 (Ledger 12/17 9:50 PM): the last line of every list email's foot. */
export const MAIL_ADULT_LINE = '18 and over.';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const https = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);
const WEEKDAY = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
const MONDAY = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const SIX = (a?: readonly unknown[]) => Array.isArray(a) && a.length === 6;
const DIGITS = /\b\d{3}\b|\b\d-\d-\d\b/;

/** An email address in a link (a handle such as youtube.com/@name is not one). */
export const EMAIL_IN_LINK = /[A-Za-z0-9._%+-]+(?:@|%40)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
/** "?src=email&m={id}" on every link; never an address in a link. */
export function mailLink(url: string, id: MailId): string {
  const u = new URL(url); u.searchParams.set('src', 'email'); u.searchParams.set('m', id);
  const s = u.toString();
  if (EMAIL_IN_LINK.test(s)) throw new Error(`MAIL-1 ${id}: a link holds an address`);
  return s;
}

/** CTA-2 item 7: the first line of every Pro message to a Free member. null = they did nothing, and nothing goes out. */
export function didLine(x: { plays: number; tracked: number }): string | null {
  if (x.plays > 0) return `${x.plays} ${x.plays === 1 ? 'play' : 'plays'} logged this week.`;
  return x.tracked > 0 ? `You track ${x.tracked} ${x.tracked === 1 ? 'number' : 'numbers'}.` : null;
}

export function buildMail(id: MailId, c: MailCtx): Mail {
  const d = MAIL1.find(x => x.id === id);
  if (!d) throw new Error(`MAIL-1: no email ${id}`);
  // The gates the builder can see.
  if (!https(c.urls.unsubscribe)) throw new Error(`MAIL-1 ${id}: no unsubscribe link — it must exist before any send`);
  if (!https(c.urls.settings)) throw new Error(`MAIL-1 ${id}: no email-settings link (daily | weekly | stop)`);
  if (!c.postalAddress || c.postalAddress.trim().length < 10) throw new Error(`MAIL-1 ${id}: no postal address — it must be in the footer before any send`);
  if (!isListSender(c.sender)) throw new Error(`MAIL-1 ${id}: the sender must be an address on ${LIST_MAIL_HOST}`);
  for (const f of d.needs ?? []) if (!(c.features ?? []).includes(f)) throw new Error(`MAIL-1 ${id}: needs the PRO2 tool "${f}", which is not live`);
  if (d.proWeekOnly && c.proWeekOpen !== true) throw new Error(`MAIL-1 ${id}: only while the Pro week offer window is open`);
  if (d.group === 'W' && !c.proWeekEnds) throw new Error(`MAIL-1 ${id}: Pro week mail needs the member's end date`);
  if (/^\d{4}-\d\d-\d\d$/.test(c.date) === false) throw new Error(`MAIL-1 ${id}: bad date`);

  const hasState = !!c.state && c.state.trim().length > 0;
  const tok = (s: string) => s
    .replace(/\{state\}/g, hasState ? c.state!.trim() : '')
    .replace(/\{weekday\}/g, WEEKDAY(c.date)).replace(/\{date\}/g, MONDAY(c.date))
    .replace(/\{first\}/g, () => c.firstName || 'there').replace(/\{price\}/g, PRO_PRICE_DISPLAY).replace(/\{cents\}/g, String(CENTS))
    .replace(/\{tracked\}/g, String(c.tracked ?? 0)).replace(/\{paused\}/g, String(c.paused ?? 0))
    .replace(/\{endDate\}/g, c.proWeekEnds ? `${WEEKDAY(c.proWeekEnds)}, ${MONDAY(c.proWeekEnds)}` : '')
    .replace(/\{proAt\}/g, () => { if (!c.proAt) throw new Error(`MAIL-1 ${id}: the time the board went up to Pro is required`); return c.proAt; })
    .replace(/\{freeAt\}/g, () => { if (!c.freeAt) throw new Error(`MAIL-1 ${id}: the time the board opened to Free is required`); return c.freeAt; });

  // "{ST}: 471 midday." is a DRAWN number, not one of ours, and only while it is fresh: yesterday's or today's.
  const mid = c.midday && /^\d{3}$/.test(c.midday.number) && c.midday.date <= c.date && (Date.parse(c.date) - Date.parse(c.midday.date)) / 86_400_000 <= 1 ? c.midday : null;
  const head = d.daily && mid ? `${mid.code}: ${mid.number} midday.` : '';
  const subject = head ? d.daily!.replace('{ST}: {midday} midday.', head) : tok(!hasState && d.stateFallback?.subject ? d.stateFallback.subject : d.subject);
  const preheader = tok(d.pre);
  // No board number in any subject or preheader.
  if (DIGITS.test(subject.replace(head, '')) || DIGITS.test(preheader)) throw new Error(`MAIL-1 ${id}: a board number in the subject or preheader`);

  const INK = '#15132E', NIGHT = '#1E1B4B', PAPER = '#F7F6FC', GOLD = '#FBBF24', LINK = '#6D28D9', SMALL = '#4A4863';
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const mono = "font-family:'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";
  const L = (door: Door) => mailLink(c.urls[door], id);
  const text: string[] = [];

  // Text tiles, never a picture. A covered tile is an empty tile.
  const tile = (n: string | null, stamp?: string, gold?: boolean) => `<td width="33%" style="padding:4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" class="tile" style="background:#14102B;border:1px solid ${gold ? GOLD : '#3B3466'};border-radius:12px;padding:8px 2px;height:44px;${mono};font-size:28px;line-height:34px;font-weight:700;color:${n ? '#FFFFFF' : '#14102B'};">${n ? esc(n) : '&nbsp;'}${stamp ? `<div style="${font};font-size:11px;line-height:14px;font-weight:600;color:${gold ? GOLD : '#A8A3C7'};">${esc(stamp)}</div>` : ''}</td></tr></table></td>`;
  const grid = (cells: string[], label: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" aria-label="${esc(label)}"><tr>${cells.slice(0, 3).join('')}</tr><tr>${cells.slice(3, 6).join('')}</tr></table>`;
  const stampOf = (s: Stamped) => (s.match ? `${s.match.state} ${s.match.draw} · ${s.match.exact ? 'exact order' : 'any order'}` : 'no match');
  const stampedGrid = (xs: Stamped[], label: string) => { text.push(label + ': ' + xs.map(s => `${s.n} (${stampOf(s)})`).join(', ')); return grid(xs.map(s => tile(s.n, stampOf(s), !!s.match)), label); };
  const plainGrid = (xs: string[], label: string) => { text.push(label + ': ' + xs.join('  ')); return grid(xs.map(n => tile(n)), label); };
  const need = <T,>(v: T | undefined, what: string): T => { if (v === undefined || v === null) throw new Error(`MAIL-1 ${id}: ${what} is required`); return v; };

  const html: string[] = [];
  const para = (t: string, extra = '') => { text.push(t); return `<p style="margin:0 0 10px;font-size:16px;line-height:23px;color:${INK};${extra}">${esc(t)}</p>`; };
  for (const b of d.blocks) {
    if (b.k === 'lead') {
      const t = need(c.today, "today's board"); if (!SIX(t.numbers)) throw new Error(`MAIL-1 ${id}: today's board is six numbers`);
      // Lead mail shows ONLY the first number of an ungraded board; a fully graded day may be shown in full.
      html.push(t.graded ? plainGrid(t.numbers, "Today's board, graded") : (text.push(`Today's board: ${t.numbers[0]} and five covered`), grid([tile(t.numbers[0]), tile(null), tile(null), tile(null), tile(null), tile(null)], "Today's board: one number open, five covered")));
    } else if (b.k === 'today') { const t = need(c.today, "today's board"); if (!SIX(t.numbers)) throw new Error(`MAIL-1 ${id}: today's board is six numbers`); html.push(plainGrid(t.numbers, "Today's All-Day board")); }
    else if (b.k === 'yesterday') { const y = need(c.yesterday, "yesterday's stamps"); if (!SIX(y)) throw new Error(`MAIL-1 ${id}: yesterday is six numbers`); html.push(stampedGrid(y, "Yesterday's six")); }
    else if (b.k === 'midday') { const m = need(c.middayToday, "today's Midday board"); if (!SIX(m)) throw new Error(`MAIL-1 ${id}: the Midday board is six numbers`); html.push(plainGrid(m, "Today's Midday board, now open")); }
    else if (b.k === 'three') { const t = need(c.three, "today's three boards"); for (const [k, v] of [['All-Day', t.allday], ['Midday', t.midday], ['Evening', t.evening]] as const) { if (!SIX(v)) throw new Error(`MAIL-1 ${id}: ${k} is six numbers`); html.push(`<h3 style="margin:12px 0 6px;${font};font-size:15px;color:${INK};">${k}</h3>` + plainGrid(v as string[], k)); } }
    else if (b.k === 'threeYesterday') { const t = need(c.threeYesterday, "yesterday's three"); for (const [k, v] of [['All-Day', t.allday], ['Midday', t.midday], ['Evening', t.evening]] as const) html.push(`<h3 style="margin:12px 0 6px;${font};font-size:15px;color:${INK};">${k}</h3>` + stampedGrid(v as Stamped[], `Yesterday's ${k}`)); }
    else if (b.k === 'p') {
      if (b.t.startsWith('§PROWEEK ')) { if (c.proWeekOpen === true) html.push(para(tok(b.t.slice(9)), 'font-weight:700;')); }
      else html.push(para(tok(b.t)));
    }
    else if (b.k === 'list') { const items = b.items.map(tok); text.push(...items); html.push(`<ul style="margin:0 0 10px;padding-left:20px;${font};font-size:16px;line-height:24px;color:${INK};">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`); }
    else if (b.k === 'result') { if (mid) html.push(para(`${hasState ? c.state!.trim() : mid.code} midday, ${WEEKDAY(mid.date)}, ${MONDAY(mid.date)}: ${mid.number}`, 'font-weight:700;')); }
    else if (b.k === 'did') html.push(para(didLine(need(c.did, 'what the member did this week')) ?? (() => { throw new Error(`MAIL-1 ${id}: the member did nothing this week, so there is no mail`); })(), 'font-weight:700;'));
    else if (b.k === 'drawn') { const x = need(c.drawn, 'the draw'); html.push(para(`${x.n}: drawn ${x.as === x.n ? 'in this order' : `as ${x.as}, any order`}.`, 'font-weight:700;') + para(`${x.state} ${x.draw}, ${WEEKDAY(x.date)}, ${MONDAY(x.date)}.`)); }
    else if (b.k === 'paused') { if ((c.paused ?? 0) > 0) html.push(para(tok('You have {paused} tracked numbers paused. Pro turns them back on.'), 'font-weight:700;')); }
    else if (b.k === 'steps') {
      const done = need(c.stepsDone, 'the steps done'); if (done < 2 || done > 5) throw new Error(`MAIL-1 ${id}: steps done is 2 to 5 (1 and 2 are done on arrival)`);
      const open: [string, Door][] = ([['Track a number', 'track'], ['Follow a second state', 'states'], ['Open a covered board', 'app']] as [string, Door][]).slice(done - 2);
      text.push(`${done} of 5 done`, ...open.map(([l, dd]) => `${l}: ${L(dd)}`));
      html.push(`<p style="margin:0 0 6px;${font};font-size:16px;font-weight:700;color:${INK};">${done} of 5 done</p><ul style="margin:0 0 10px;padding-left:20px;${font};font-size:16px;line-height:26px;">${open.map(([l, dd]) => `<li><a href="${esc(L(dd))}" style="color:${LINK};font-weight:700;">${esc(l)}</a></li>`).join('')}</ul>`);
    }
    else if (b.k === 'week') {
      const w = need(c.week, 'the week rows'); if (w.length !== 7) throw new Error(`MAIL-1 ${id}: the week is seven days`);
      const rows = w.map(r => `${WEEKDAY(r.day).slice(0, 3)} ${MONDAY(r.day)}: ${r.boards} boards. ${r.matches.length ? r.matches.map(m => `${m.n}, ${m.state} ${m.draw}, ${m.exact ? 'exact order' : 'any order'}`).join('; ') : 'No match.'}`);
      text.push(...rows);
      html.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${font};font-size:15px;line-height:21px;color:${INK};">${rows.map(r => `<tr><td style="padding:6px 0;border-bottom:1px solid rgba(21,19,46,.12);">${esc(r)}</td></tr>`).join('')}</table>`);
    }
    else if (b.k === 'theirs') {
      const lines = [
        (c.theirDrawn ?? []).length ? `Your tracked numbers drawn this week: ${(c.theirDrawn ?? []).join(', ')}.` : 'None of your tracked numbers was drawn this week.',
        (c.statesFollowed ?? []).length ? `States you follow: ${(c.statesFollowed ?? []).join(', ')}.` : null,
      ].filter(Boolean) as string[];
      html.push(`<h2 style="margin:16px 0 8px;${font};font-size:18px;color:${INK};">Your week</h2>` + lines.map(l => para(l)).join(''));
    }
  }

  const button = tok(!hasState && d.stateFallback?.button ? d.stateFallback.button : d.button[0]);
  const second = d.second ? tok(d.second[0]) : null;
  const social = (d.group === 'P' || d.group === 'W' || d.id === 'R1' ? accountsFor(true) : publicAccounts()).map(a => `<a href="${esc(mailLink(a.url, id))}" style="color:${LINK};font-weight:600;white-space:nowrap;">${esc(a.name)}</a>`).join(' &middot; ');
  const doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(subject)}</title>
<style>@media (prefers-color-scheme: dark){.paper{background:#0F0D24 !important}.ink,.ink p,.ink li,.ink h2,.ink h3,.ink td{color:#ECEAF8 !important}.small,.small p{color:#B9B5D6 !important}.ink a,.small a{color:#C4B5FD !important}.door2{border-color:#ECEAF8 !important}.door2 a{color:#ECEAF8 !important}}</style></head>
<body class="paper" style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="paper" style="background:${PAPER};"><tr><td align="center" style="padding:0 12px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="background:${NIGHT};border-radius:0 0 16px 16px;padding:16px 20px;${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="${font};font-size:18px;font-weight:800;color:#FFFFFF;"><span style="color:${GOLD};">&#9889;</span> HitMaster <span style="color:#2BFFD0;">ZK6</span></td>
<td align="right" width="44"><img src="${esc(c.urls.anchor)}" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px;"></td>
</tr></table></td></tr>
<tr><td class="ink" style="padding:20px 4px 4px;${font};color:${INK};">
<h1 style="margin:0 0 12px;font-size:24px;line-height:30px;">${esc(subject)}</h1>
${html.join('\n')}
</td></tr>
<tr><td style="padding:14px 4px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${GOLD}" style="border-radius:14px;"><a href="${esc(L(d.button[1]))}" style="display:block;padding:16px 20px;${font};font-size:17px;font-weight:700;color:${INK};text-decoration:none;">${esc(button)}</a></td></tr></table>
${(d.after ?? []).map(t => `<p class="ink" style="margin:14px 0 0;${font};font-size:15px;line-height:22px;color:${INK};">${esc(t)}</p>`).join('')}${second ? `<p class="ink" style="margin:12px 0 0;text-align:center;${font};font-size:15px;"><a href="${esc(L(d.second![1]))}" style="color:${LINK};font-weight:700;">${esc(second)}</a></p>` : ''}</td></tr>
<tr><td class="small" style="padding:24px 4px 0;${font};font-size:13px;line-height:19px;color:${SMALL};">
<p style="margin:0 0 10px;">${esc(MEMBER_COPY.canonical)}</p>
<p style="margin:0 0 10px;">${social}</p>
<p style="margin:0 0 10px;"><a href="${esc(mailLink(c.urls.unsubscribe, id))}" style="color:${LINK};">Unsubscribe</a> &middot; <a href="${esc(mailLink(c.urls.settings, id))}" style="color:${LINK};">Email settings</a>${d.group === 'R' ? '' : ' (daily, weekly or stop)'}</p>
<p style="margin:0 0 10px;">HitMaster ZK6 · ${esc(c.postalAddress.trim())} · ${esc(SEARCH_SITE_HOST)}</p>
<p style="margin:0;">${esc(MAIL_ADULT_LINE)}</p>
</td></tr>
</table></td></tr></table>
</body></html>
`;
  const plain = [subject, '', ...text, '', `${button}: ${L(d.button[1])}`, ...(second ? [`${second}: ${L(d.second![1])}`] : []), ...(d.after ?? []), '',
    MEMBER_COPY.canonical, `Unsubscribe: ${mailLink(c.urls.unsubscribe, id)}`, `Email settings: ${mailLink(c.urls.settings, id)}`, `HitMaster ZK6 · ${c.postalAddress.trim()}`, MAIL_ADULT_LINE].join('\n');
  return { id, group: d.group, subject, preheader, html: doc, text: plain };
}
