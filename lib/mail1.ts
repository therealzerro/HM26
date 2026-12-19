/**
 * MAIL-1 — the email set (Ledger 12/15 8:16 PM ET, "ORDER MAIL-1"). FILES ONLY: PURE builders. Nothing here sends, and nothing in
 * the repo sends these. Gates before any send (unchanged): a list sender on LIST_MAIL_HOST with its own approval, the postal address,
 * unsubscribe and delete working, the real domain, the operator's go. Every build THROWS without an
 * unsubscribe link, an email-settings link and a postal address (the same rule as the welcome email's builder).
 *
 * Copy is Ledger's, word for word, except the lines changed in COPY_CHANGES (each with its reason). Voice: the public site's
 * (MKT-108 R-4): checked with site/lint.ts in __tests__/mail1.test.ts.
 */
import { FLASH } from '../supabase/functions/_shared/proPrice';
import { PRO_PRICE_DISPLAY, PRO_PRICE_USD } from '../constants/proOffer';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { accountsFor, FREE_GROUP_URL, publicAccounts } from '../constants/social';
import { LIST_MAIL_HOST, isListSender } from '../constants/mail';
import { PRO_TIME } from '../constants/openTimes';
import { LADDER, PRO_LADDER_LINES } from '../constants/ladder';
import { darkColors } from './theme/palettes';
import { heatColor } from './theme/heat';
import { scopeAccent } from './scopeAccent';

export type MailGroup = 'L' | 'F' | 'B' | 'W' | 'P' | 'N' | 'R';
export type MailId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7' | 'D1' | 'F1' | 'N1' | 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'W1' | 'W3' | 'W5' | 'W7' | 'W8' | 'P1' | 'P2' | 'R1' | 'R2' | 'G1' | 'T1';
/** PRO2 tools an email talks about. An email that needs one refuses to build until the caller says it is live. */
export type MailFeature = 'tracking' | 'search_all' | 'my_states' | 'history_tools' | 'checklist';
export type Door = 'signIn' | 'app' | 'proSheet' | 'record' | 'freeGroup' | 'proFacebook' | 'track' | 'states' | 'search' | 'gift';

/** One stamped number of a graded board. */
export interface Stamped { n: string; match: null | { state: string; draw: string; exact: boolean } }
/** MAIL-DESIGN-1: what the app's Slates card shows beside one number: the ZK6 score and the four measures, each 0 to 100. `n` is the number it belongs to. */
export interface Scored { n: string; score: number; b: number; p: number; c: number; d: number }
export interface WeekRow { day: string; boards: number; matches: { state: string; draw: string; n: string; exact: boolean }[] }

export interface MailCtx {
  /** The send day, YYYY-MM-DD, Eastern. */
  date: string;
  /** False = today's board was not up before the first draw: no line may say it was. */
  boardBefore?: boolean;
  /** The member's state's name, when known; otherwise the fallback line is used. */
  state?: string | null;
  /** Today's All-Day board in posted order, and whether its day is fully graded. */
  today?: { numbers: string[]; graded: boolean };
  /** The scores of today's boards, in posted order. A tile is never drawn without its own number's score. `cover` = the stored All-Day board, for R1, where every number is covered. */
  scores?: { allday?: Scored[]; midday?: Scored[]; evening?: Scored[]; cover?: Scored[] };
  /** L1-CONSENT-2: this person saw one of the three "we'll write" sentences, so L1 opens by answering it. */
  askedToHear?: boolean;
  /** Yesterday's All-Day board, each number stamped. */
  yesterday?: Stamped[];
  /** Pro's three boards today (P1, W1). */
  three?: { allday: string[]; midday: string[]; evening: string[] };
  /** Yesterday's three, stamped (P1). */
  threeYesterday?: { allday: Stamped[]; midday: Stamped[]; evening: Stamped[] };
  /** Midday and Evening are both stored, so "open to Pro now" is true. The line is left out otherwise. */
  proOpen?: boolean;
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
  /** G1 (GIFT-PRO-1): how many days the gift is. */
  giftDays?: number;
  /** T1 (PRO7-1): places left at the flash price, counted from the roster at the send; 0 or missing = the line is left out. */
  flashLeft?: number;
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
  { id: 'F1, B1', was: 'opened to Pro at 8:30 this morning', now: 'no clock time', why: 'MAIL-DESIGN-1 (Ledger 12/18 2:40 PM), item 4.' },
  { id: 'B1, B6, R1', was: 'Pro opens it the moment it is stored', now: `Pro opens it at ${PRO_TIME} Eastern`, why: 'OPEN-TIMES-1 (Ledger 12/19 5:25 AM): Pro has a board at the one set time.' },
  { id: 'P1', was: "Today's 18, scored and ranked. Before the draw. With yesterday's 18.", now: "Today's 18, each with its ZK6 score. Today only, no places.", why: 'OPEN-TIMES-1 section 4, and no place beside a score (Ledger 12/19 5:30 AM).' },
  { id: 'L7, W7, W8', was: 'the All-Day six each morning', now: 'the All-Day six', why: 'R-C: no promise of a time of day.' },
  { id: 'L6, P2', was: 'match or no match / No match.', now: 'a match is named, a miss carries no words', why: 'MAIL-DESIGN-1, item 3.' },
  { id: 'L5, L7', was: 'Your first week is Pro. No card.', now: 'sent / shown only while the offer window is open', why: 'True only while PRO-WEEK-1\'s window is open.' },
  { id: 'L4, B2, B3, B4, B5, W1, W3, W5', was: 'as written', now: 'built, but refuse to build until their PRO2 tool is live', why: 'Tracking, search across states, your own states and history tools are not built yet (PRO2 Phase 0).' },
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
  | { k: 'h'; t: string }                   // a small heading
  | { k: 'list'; items: string[] }
  | { k: 'steps' }                          // "{n} of 5 done" + the open steps as links
  | { k: 'week' } | { k: 'theirs' }
  | { k: 'result' }                         // the state's latest midday number, with its date
  | { k: 'did' }                            // what the member did this week, first in every B mail
  | { k: 'drawn' }                          // N1: the draw of a tracked number
  | { k: 'paused' }                         // B mail's first line when {paused} > 0
  | { k: 'button'; note?: string }          // the email's one button, high in the email; it stands again at the end
  | { k: 'covered' }                        // R1: today's All-Day six, every number covered, with its heading and one line. Left out when no board is stored
  | { k: 'teaser' }                         // R2: one number open, five covered. Left out when no board is public yet
  | { k: 'table'; head: [string, string]; rows: [string, string, string][] };
interface Def {
  id: MailId; group: MailGroup; subject: string; pre: string; /** item 13: the preview on a day today's board was not up before the first draw */ preLate?: string; h1?: string; blocks: Block[];
  button: [string, Door]; /** Lines under the button. */ after?: readonly string[]; second?: [string, Door]; needs?: MailFeature[]; proWeekOnly?: true; stateFallback?: { subject?: string; button?: string };
  /** The daily subject (CTA-2 item 7), used when the state's midday number is in hand and no older than yesterday. */
  daily?: string;
}

const B_DOORS = { button: ['See Pro', 'proSheet'] as [string, Door], second: ['Subscribe on Facebook', 'proFacebook'] as [string, Door] };
const DRAWN_LINE = 'This shows what was drawn. It does not show what will be drawn.';

export const MAIL1: readonly Def[] = [
  // GROUP L: gave an email, no account.
  { id: 'L1', group: 'L', subject: "Today's six are scored. One is open.", pre: 'The other five open when you log in.',
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Six signals, posted before the draw. You are looking at one. Log in and the cover comes off the rest.' }, { k: 'p', t: '§PROWEEK 7 days of Pro free. No card. Ends by itself.' }],
    button: ["Open today's six", 'signIn'] },
  { id: 'L2', group: 'L', subject: "Yesterday's board, graded in the open", pre: 'Every match and every miss. Nothing edited.',
    blocks: [{ k: 'h', t: "Yesterday's six, put to the test" }, { k: 'yesterday' }, { k: 'p', t: "We post first. We grade after. Today's board is up now, and one number is open:" }, { k: 'lead' }],
    button: ["Open today's six", 'signIn'] },
  { id: 'L3', group: 'L', subject: '{state} results, the way you already read them', pre: 'Midday and Evening, by date. Free in the web app.',
    stateFallback: { subject: "Your state's results, the way you already read them", button: 'Choose your state' },
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Choose a state. See each draw as a block. Go back by date. Trace any number across every state.' }],
    button: ['Open {state}', 'signIn'] },
  { id: 'L4', group: 'L', subject: 'Give us three numbers', pre: 'We check every draw for them. You just look.', needs: ['tracking'],
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Save the numbers you follow. Each time one is drawn in your state, it is waiting for you when you log in. Three numbers free.' }, { k: 'p', t: DRAWN_LINE }],
    button: ['Track my numbers', 'signIn'] },
  { id: 'L5', group: 'L', subject: 'Your first week is Pro. No card.', pre: 'All three boards, before the draw, for seven days.', proWeekOnly: true,
    blocks: [{ k: 'lead' }, { k: 'p', t: 'Log in once and your Pro week starts: three boards a day, every state, full history. On day eight you keep the free side. Nothing to cancel.' }],
    button: ['Start my Pro week', 'signIn'] },
  { id: 'L6', group: 'L', subject: 'How a board gets graded', pre: 'Posted before the draw. Checked after. On the record.',
    blocks: [{ k: 'list', items: ['1. Six signals are posted each day.', '2. After each draw, every number is checked against what was drawn.', '3. A match is stamped with its state and draw. Every number stays on the record, matched or missed.'] }, { k: 'p', t: "Today's board:" }, { k: 'lead' }],
    button: ['See it for yourself', 'signIn'] },
  { id: 'L7', group: 'L', subject: 'You asked for the board. Here is all of it.', pre: 'Free and Pro, side by side.',
    blocks: [{ k: 'lead' }, { k: 'p', t: 'FREE: the All-Day six, results for your state, three tracked numbers, the last 7 days of your own log.' }, { k: 'p', t: `PRO, {price}: your whole log, up to ${LADDER.trackedPro} tracked numbers in any state, search in every state with the full history, and all three boards before the draw.` }, { k: 'p', t: '§PROWEEK Your first week is Pro. No card.' }],
    button: ['Log in free', 'signIn'] },
  // After the first seven (CTA-2 item 7): Tuesday and Friday. "Today's board is up", not "six inside": a lead's mail shows one of the six.
  { id: 'D1', group: 'L', subject: "Today's six are scored. One is open.", pre: 'The other five open when you log in.', daily: "{ST}: {midday} midday. Today's six are scored.",
    blocks: [{ k: 'result' }, { k: 'lead' }, { k: 'p', t: '§PROWEEK 7 days of Pro free. No card. Ends by itself.' }], button: ["Open today's six", 'signIn'] },
  // GROUP F: Free members.
  { id: 'F1', group: 'F', subject: "Today's six are scored", pre: 'Six signals, scored, posted before the draw.', preLate: 'Six signals, scored.', daily: "{ST}: {midday} midday. Today's six are scored.",
    blocks: [{ k: 'result' }, { k: 'today' }, { k: 'h', t: "Yesterday's six, put to the test" }, { k: 'yesterday' }, { k: 'p', t: '§PROOPEN Midday and Evening are open to Pro now.' }],
    button: ['Open the app', 'app'] },
  // CTA-2 item 7, "Tell me when my number draws", by email. Sells nothing. The subject holds no number.
  { id: 'N1', group: 'N', subject: 'A number you track was drawn', pre: 'The state, the draw and the date are inside.', needs: ['tracking'],
    blocks: [{ k: 'drawn' }, { k: 'p', t: DRAWN_LINE }], button: ['Open my numbers', 'track'] },
  // BENEFIT MAIL (Free): at most every 72 hours after the evening import, and only to a member who did something (CTA-2 item 7).
  { id: 'B1', group: 'B', subject: 'Two boards went up without you', pre: 'Pro reads them first. They opened to you later.',
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'midday' }, { k: 'p', t: `Pro opens it at ${PRO_TIME} Eastern. Same six signals for everyone. Pro stops waiting.` }], ...B_DOORS },
  { id: 'B2', group: 'B', subject: 'Three numbers is a start', pre: 'Pro tracks every number you follow, in every state.', needs: ['tracking'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: `{tracked} of ${LADDER.trackedFree} in use.` }, { k: 'p', t: 'With Pro, every number you follow is checked against every draw in every state, and waits for you when you log in. For example: "Drawn: Ohio Evening, Dec 14, any order."' }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B3', group: 'B', subject: 'One number. Every state. The full history.', pre: 'Pro search does not stop at your state line.', needs: ['search_all'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: `Free: search your own state, the last ${LADDER.searchDays} days. Pro: every state, the full history, by state, draw and date.` }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B4', group: 'B', subject: 'Eight states on one sheet', pre: 'Follow where you play and where your people play.', needs: ['my_states'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: `Pro keeps up to ${LADDER.statesPro} states and puts their results in one place. Free keeps ${LADDER.statesFree}.` }], ...B_DOORS },
  { id: 'B5', group: 'B', subject: 'The whole calendar, yours to print', pre: 'Full history, calendar, print and download.', needs: ['history_tools'],
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'p', t: "Pro keeps every month of the full history on the calendar, with a print view and a download of a state's month. Free keeps 30 days." }, { k: 'p', t: DRAWN_LINE }], ...B_DOORS },
  { id: 'B6', group: 'B', subject: 'Pro is {price}', pre: 'About {cents} cents a day. Both doors inside.',
    blocks: [{ k: 'did' }, { k: 'paused' }, { k: 'list', items: PRO_LADDER_LINES.map(l => `${l}.`.replace('an alert here', 'an alert in the app')) }, { k: 'p', t: '{price}. About {cents} cents a day.' }],
    button: ['Go Pro in the app', 'proSheet'], second: ['Go Pro on Facebook', 'proFacebook'] },
  // GROUP W: Pro week guide (replaces B mail while it runs).
  { id: 'W1', group: 'W', subject: 'Your Pro week started', pre: 'Seven days. No card. Here is where to begin.', needs: ['checklist', 'tracking'],
    blocks: [{ k: 'steps' }, { k: 'p', t: "Today's three boards:" }, { k: 'three' }], button: ['Track a number', 'track'] },
  { id: 'W3', group: 'W', subject: 'Your Pro week: add more states', pre: `Free keeps ${LADDER.statesFree} states. Pro keeps ${LADDER.statesPro}.`, needs: ['my_states'],
    blocks: [{ k: 'p', t: `Free keeps ${LADDER.statesFree} states. Pro keeps up to ${LADDER.statesPro}, and their results come first on every screen.` }], button: ['Add a state', 'states'] },
  { id: 'W5', group: 'W', subject: 'Your Pro week: search every state', pre: 'One number, every state, the full history.', needs: ['search_all'],
    blocks: [{ k: 'p', t: 'Try one now: type any three digits and see every draw of them, in every state, across the full history.' }, { k: 'p', t: DRAWN_LINE }], button: ['Search a number', 'search'] },
  { id: 'W7', group: 'W', subject: 'Your Pro week ends tomorrow', pre: 'Nothing is deleted. Here is what pauses.',
    blocks: [{ k: 'p', t: 'Your Pro week ends {endDate}. What stays: the All-Day six, results for your state, three tracked numbers.' }, { k: 'p', t: 'What pauses: Midday and Evening before the draw, every other state, tracked numbers past three ({tracked} in use).' }, { k: 'p', t: 'Pro is {price}.' }],
    button: ['Keep Pro', 'proSheet'], second: ['Keep Pro on Facebook', 'proFacebook'] },
  { id: 'W8', group: 'W', subject: 'Your Pro week ended. Your work is safe.', pre: '{paused} tracked numbers are paused, not gone.',
    blocks: [{ k: 'p', t: 'What stays: the All-Day six, results for your state, three tracked numbers.' }, { k: 'p', t: 'What is paused: Midday and Evening before the draw, every other state, {paused} tracked numbers.' }],
    button: ['Keep Pro', 'proSheet'], second: ['Keep Pro on Facebook', 'proFacebook'] },
  // T1 (PRO7-1, Ledger 12/19 11:00 AM): the one email of the 7-day offer, the day before it ends. The sentences are the order's; the flash line only while places are left.
  { id: 'T1', group: 'W', subject: 'Your Pro week ends tomorrow', pre: 'Keep Pro on our Facebook Page, with the same email.',
    blocks: [{ k: 'p', t: 'Your Pro week ends tomorrow, {endDate}.' }, { k: 'p', t: 'Keep Pro: subscribe on our Facebook Page ({price}) with the same email. Pro turns on by itself.' },
      { k: 'p', t: '§FLASH Flash sale: {flash} while spots last. {left} left.' }, { k: 'button' }, { k: 'p', t: 'If you do nothing, your account goes back to Free tomorrow. You are not charged, and what you saved stays.' }],
    button: ['Keep Pro on Facebook', 'proFacebook'] },
  // GROUP P: Pro members. No selling in either.
  // P1 (OPEN-TIMES-1 section 4): opt-in on the Pro profile. No place beside a score (Ledger 12/19 5:30 AM, ruling 3), and nothing about yesterday: its Evening board is still closed to Free at that hour.
  { id: 'P1', group: 'P', subject: "Today's 18, each with its ZK6 score", pre: 'All-Day, Midday and Evening are open to Pro.',
    blocks: [{ k: 'p', t: "Today's three boards, {weekday}, {date}." }, { k: 'button' }, { k: 'three' }], button: ['Open them in the app', 'signIn'],
    after: ['You turned this email on in your Pro profile. Turn it off there, or unsubscribe below.'] },
  { id: 'P2', group: 'P', subject: 'Your week on the record', pre: 'Seven days. Every board. Every match and miss.',
    blocks: [{ k: 'week' }, { k: 'theirs' }], button: ['Open the record', 'record'], second: ['The full public record', 'record'] },
  // GROUP R (ROSTER-MAIL-1, Ledger 12/18 12:58 PM): a Facebook Pro subscriber who has not signed in to the app. No price, no selling: they already pay.
  { id: 'R1', group: 'R', subject: 'Your HitMaster Pro now works in the app', pre: 'Sign in with the email on your Facebook subscription. Pro turns on by itself.',
    blocks: [{ k: 'p', t: 'Hi {first},' }, { k: 'p', t: "You're a HitMaster Pro member through Facebook. Your Pro now opens the HitMaster web app, and it does far more than the group can." },
      { k: 'button', note: 'Sign in with this email address, the one on your Facebook subscription, and Pro turns on by itself.' }, { k: 'covered' },
      { k: 'table', head: ['In the Facebook group', 'In the app with your Pro'], rows: [
        ['When boards show up', 'When it is posted', `At ${PRO_TIME} Eastern`], ['Signals', 'The board image', 'All 18, each with its ZK6 score and four measures'],
        ['Results', 'None', 'Every state in one place. Choose yours and it comes first'], ['Your numbers', 'None', `Track up to ${LADDER.trackedPro} and see when each is drawn`],
        ['Your plays', 'None', 'Log them and see your week'], ['The record', 'In posts', 'Every board graded, every match marked'], ['Number history', 'None', 'Look up any number']] }],
    button: ['Open my Pro', 'signIn'],
    after: ['If you see Free after you sign in, tap "I subscribed on Facebook" in your account and we\'ll match it by hand.', 'Nothing changes with your subscription. It stays on Facebook.'] },
  // R2 (Ledger 12/18 1:10 PM; MAIL-DESIGN-1 2:50 PM): asked for a sign-in link and never signed in. The free-week lines show only while this person can still start it.
  { id: 'R2', group: 'R', subject: 'Finish signing in to HitMaster', pre: 'Your board is waiting. One tap sends a fresh sign-in link.', h1: 'Your board is waiting',
    blocks: [{ k: 'p', t: "You asked to sign in, but the link didn't get used. Links can arrive late with some email providers." },
      { k: 'button', note: "It arrives in a minute or two. Check Promotions or Spam if you don't see it." }, { k: 'teaser' },
      { k: 'p', t: '§PROWEEK Then start 7 days of Pro free: Midday and Evening before the draws, all 18 signals. No card. Ends by itself.' }],
    button: ['Send my sign-in link', 'signIn'] },
  // G1 (GIFT-PRO-1): the operator's gift, sent only by his press, to the one address the link was made for. The link itself stands on the button and nowhere near the preview line.
  { id: 'G1', group: 'R', subject: "You've been given {gift} days of HitMaster Pro", pre: 'Open it, sign in with this email address, and your Pro is on.',
    blocks: [{ k: 'p', t: 'Open it and sign in with this email address. Your {gift} days are added then, and they end by themselves.' },
      { k: 'button', note: 'This link works once and expires in 14 days.' }, { k: 'covered' }],
    button: ['Open my Pro', 'gift'] },
];

/** MAIL-2 (Ledger 12/17 9:50 PM): the last line of every list email's foot. */
export const MAIL_ADULT_LINE = '18 and over.';
/** MAIL-DESIGN-1, item 4: the standing line of every foot. No promise of when a board is graded (R-C). */
export const MAIL_STANDING_LINE = 'Six signals a day. Graded across 42 states and provinces. Every match and every miss on the record.';
/** Words no email may hold, checked on the finished email: a miss carries no words, and nothing promises a same-day grade. */
export const MAIL_BANNED: readonly RegExp[] = [/\bno match\b/i, /graded the same day/i];
/** The four measures as the app's Slates card draws them: its letters, its colours (constants/theme.ts, dark), its names (PickCard M_READ). */
export const MEASURES = [['b', 'B', '#2BFFCC', 'Set history'], ['p', 'P', '#FF3D9A', 'Position pairs'], ['c', 'C', '#9B5BFF', 'Pairs together'], ['d', 'D', '#FFD93D', 'Draw spacing']] as const;
export const MATCH_GREEN = '#34C759', MATCH_GOLD = '#FFD93D';
/** Item 12: the sizes of the app's Slates Grid card (components/SlatePosterCard.tsx, makeGt); a test holds the two together. */
export const CARD = { radius: 14, border: 1.5, pad: 8, gap: 6, digits: 26, digitsLine: 28, digitsSpace: 1.5, small: 9, rank: 10, bar: 4 } as const;
/** An app colour as one solid colour over the card: mail programs do not all draw see-through colours. `a` is the app's two-figure alpha ('66'). */
const px = (c: string): number[] => (c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).concat(c.length > 7 ? parseInt(c.slice(7, 9), 16) / 255 : 1) : c.match(/[\d.]+/g)!.map(Number));
export const solid = (c: string, over: string): string => { const [r, g, b, a = 1] = px(c), o = px(over); return '#' + [r, g, b].map((v, i) => Math.round(v * a + o[i] * (1 - a)).toString(16).padStart(2, '0')).join('').toUpperCase(); };
export const CARD_FILL = solid(darkColors.card, darkColors.background);
type Scope3 = 'allday' | 'midday' | 'evening';
/** The app's two words for a number's type. A triple has its own here: the app's card has none for it. */
/** The empty space between the set line and the measures. The app's card stretches to fill the phone's screen; an email has no such height, so it is fixed here. */
const CARD_ROOM = 40;
const typeOf = (n: string) => (['', 'TPL', 'DBL', 'SGL'] as const)[new Set(n).size];
/** Item 13 (Ledger 12/18 4:05 PM ET): the preview line is hidden in the opened email, and invisible characters after it keep the body out of the inbox list. */
export const HIDE = 'display:none;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;';
export const PREVIEW_PAD = '&#847;&zwnj;&nbsp;'.repeat(120);
/** The plain-text part: each link on a line of its own under its label, and no link before character 200 (an earlier one moves down, label and all). */
export const LINK_FREE = 200;
export function layText(lines: readonly string[]): string {
  let out = ''; const held: string[] = [];
  const put = (l: string) => { out += (out ? '\n' : '') + l; };
  for (const l of lines.flatMap(x => x.split('\n'))) {
    if (out.length >= LINK_FREE && !/^(\d(st|nd|rd|th): |\d{3}, ZK6 score )/.test(l)) while (held.length) put(held.shift()!);   // never inside a board
    const m = /^(.*\S)\s+(https?:\/\/\S+)$/.exec(l);
    if (!m) put(l); else if (out.length >= LINK_FREE) put(`${m[1]}\n${m[2]}`); else { held.push(`${m[1]}\n${m[2]}`); continue; }
  }
  if (out.length >= LINK_FREE) while (held.length) put(held.shift()!);
  if (held.length) throw new Error('mail: the text part is too short to keep its links out of the preview');
  return out;
}
const SCORE_KEY = 'Each number is scored on four measures, and together they make its ZK6 score.';
const SCORE_NOTE = 'The score describes how a number sits in past draws. It does not measure how likely it is to be drawn.';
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

/** Ledger 12/18 7:15 PM, word for word: the line above the board for the "we'll write when it starts" sign-ups. */
export const L1_ASKED = "You asked us to write when the daily board email starts. Here's a first look at today's board.";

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

  if (id === 'T1' && Math.round((Date.parse(c.proWeekEnds!) - Date.parse(c.date)) / 86_400_000) !== 1) throw new Error(`MAIL-1 ${id}: only the day before the week ends`);
  if (id === 'G1' && !(c.giftDays && c.giftDays > 0)) throw new Error(`MAIL-1 ${id}: the number of days is required`);

  const hasState = !!c.state && c.state.trim().length > 0;
  const tok = (s: string) => s
    .replace(/\{state\}/g, hasState ? c.state!.trim() : '')
    .replace(/\{weekday\}/g, WEEKDAY(c.date)).replace(/\{date\}/g, MONDAY(c.date))
    .replace(/\{gift\}/g, () => String(c.giftDays))
    .replace(/\{flash\}/g, () => `$${FLASH.usd.toFixed(2)}/mo`).replace(/\{left\}/g, () => (c.flashLeft === 1 ? '1 spot' : `${c.flashLeft} spots`))
    .replace(/\{first\}/g, () => c.firstName || 'there').replace(/\{price\}/g, PRO_PRICE_DISPLAY).replace(/\{cents\}/g, String(CENTS))
    .replace(/\{tracked\}/g, String(c.tracked ?? 0)).replace(/\{paused\}/g, String(c.paused ?? 0))
    .replace(/\{endDate\}/g, c.proWeekEnds ? `${WEEKDAY(c.proWeekEnds)}, ${MONDAY(c.proWeekEnds)}` : '');

  // "{ST}: 471 midday." is a DRAWN number, not one of ours, and only while it is fresh: yesterday's or today's.
  const mid = c.midday && /^\d{3}$/.test(c.midday.number) && c.midday.date <= c.date && (Date.parse(c.date) - Date.parse(c.midday.date)) / 86_400_000 <= 1 ? c.midday : null;
  const head = d.daily && mid ? `${mid.code}: ${mid.number} midday.` : '';
  const subject = head ? d.daily!.replace('{ST}: {midday} midday.', head) : tok(!hasState && d.stateFallback?.subject ? d.stateFallback.subject : d.subject);
  const preheader = tok(c.boardBefore === false && d.preLate ? d.preLate : d.pre);
  if (/https?:|\[/i.test(preheader)) throw new Error(`MAIL-1 ${id}: a link or bracket in the preview line`);
  // No board number in any subject or preheader.
  if (DIGITS.test(subject.replace(head, '')) || DIGITS.test(preheader)) throw new Error(`MAIL-1 ${id}: a board number in the subject or preheader`);

  const INK = '#15132E', NIGHT = '#1E1B4B', PAPER = '#F7F6FC', GOLD = '#FBBF24', LINK = '#6D28D9', SMALL = '#4A4863';
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const mono = "font-family:'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";
  const L = (door: Door) => mailLink(c.urls[door], id);
  const text: string[] = [];

  // Tables, inline styles and colours on the cell itself (bgcolor too): what Gmail, Outlook, Yahoo and Apple Mail all keep. Tiles are dark in both modes.
  const T = (attrs: string, inner: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${attrs}>${inner}</table>`;
  const rowsOf = (cells: string[], per: number) => Array.from({ length: Math.ceil(cells.length / per) }, (_, r) => `<tr>${cells.slice(r * per, r * per + per).join('')}</tr>`).join('');
  const cardMono = "font-family:'JetBrains Mono','SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";
  const onCard = (colour: string) => solid(colour, CARD_FILL);
  const tiny = (colour: string, size: number = CARD.small) => `${cardMono};font-size:${size}px;line-height:${size + 3}px;font-weight:900;color:${colour};`;
  const gapRow = (h: number) => `<div style="height:${h}px;line-height:${h}px;font-size:0;">&nbsp;</div>`;
  /** Three dark slots and a small lock, all in the tier's colour. Drawn from table cells: no picture, no emoji, and not one digit. */
  const slots = (tier: string) => { const edge = onCard(tier + '66');
    const slot = `<td width="22" height="28" bgcolor="${darkColors.surface2}" style="box-sizing:border-box;width:22px;height:28px;background:${darkColors.surface2};border:1px solid ${edge};border-radius:5px;font-size:0;line-height:0;">&nbsp;</td><td width="5" style="width:5px;font-size:0;line-height:0;">&nbsp;</td>`;
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${slot.repeat(3)}<td width="14" valign="middle" style="width:14px;font-size:0;line-height:0;"><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td width="4" style="width:4px;height:5px;border:2px solid ${tier};border-bottom:0;border-radius:4px 4px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr></table><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td width="12" height="8" bgcolor="${tier}" style="width:12px;height:8px;background:${tier};border-radius:2px;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr></table>`; };
  /**
   * Item 12 (Ledger 12/18 3:45 PM ET, the operator's ruling): one signal card = the app's Slates Grid card, line for line. `open` false: the same
   * card with slots for the digits; the number is nowhere in the email. Dark in both modes, as the app's card is.
   */
  const tile = (x: Scored, open: boolean, scope: Scope3) => {
    const heat = heatColor(x.score, darkColors as never), tier = heat[0] === '#' ? heat : onCard(heat), chip = scopeAccent(scope, darkColors as never), dim = onCard(darkColors.textSecondary);
    const top = T('', `<tr><td align="left" style="${tiny(chip, CARD.rank)}"><span style="display:inline-block;padding:1px 6px;border:1px solid ${onCard(chip + '66')};border-radius:6px;background:${onCard(chip + '14')};letter-spacing:0.3px;">${{ allday: 'All-Day', midday: 'Midday', evening: 'Evening' }[scope]}</span></td><td align="right" style="${tiny(tier)}white-space:nowrap;"><span style="display:inline-block;padding:1px 6px;border:1px solid ${tier};border-radius:999px;background:${darkColors.surface2};"><span style="letter-spacing:0.8px;">ZK6</span> ${x.score}</span></td></tr>`);
    const digits = open ? `<div style="${cardMono};font-size:${CARD.digits}px;line-height:${CARD.digitsLine}px;height:${CARD.digitsLine}px;letter-spacing:${CARD.digitsSpace}px;font-weight:900;text-align:left;white-space:nowrap;color:${tier};">${esc(x.n.split('').join(' '))}</div>` : slots(tier);
    const set = T('', `<tr><td align="left" style="${tiny(dim)}font-weight:400;">${open ? `{${x.n.split('').sort().join(',')}}` : '{&bull;,&bull;,&bull;}'}</td><td align="right" style="${tiny(tier)}letter-spacing:1px;">${typeOf(x.n)}</td></tr>`);
    const track = onCard(darkColors.border);
    const bars = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;"><tr>${MEASURES.map(([k, letter, colour], m) => `<td valign="bottom" style="padding-left:${m ? 4 : 0}px;">${T('', `<tr><td align="left" style="${tiny(colour)}letter-spacing:0.4px;">${letter}</td><td align="right" style="${tiny(colour)}">${x[k]}</td></tr>`)}${gapRow(1)}${T(` bgcolor="${track}" style="background:${track};border-radius:2px;"`, `<tr>${x[k] > 0 ? `<td width="${x[k]}%" bgcolor="${colour}" style="height:${CARD.bar}px;font-size:0;line-height:0;background:${colour};border-radius:2px;">&nbsp;</td>` : ''}${x[k] < 100 ? `<td width="${100 - x[k]}%" style="height:${CARD.bar}px;font-size:0;line-height:0;">&nbsp;</td>` : ''}</tr>`)}</td>`).join('')}</tr></table>`;
    return `<td width="50%" valign="top" style="padding:${CARD.gap / 2}px;">${T(` class="card" bgcolor="${CARD_FILL}" style="background:${CARD_FILL};border:${CARD.border}px solid ${onCard(tier + '66')};border-radius:${CARD.radius}px;border-collapse:separate;"`, `<tr><td style="padding:${CARD.pad}px;">${top}${gapRow(4)}${digits}${gapRow(4)}${set}${gapRow(CARD_ROOM)}${bars}</td></tr>`)}</td>`; };
  const measured = (x: Scored) => MEASURES.map(([k, letter]) => `${letter} ${x[k]}`).join(' ');
  const board = (xs: Scored[], label: string, open: number, key = true, scope: Scope3 = 'allday') => {
    text.push(`${label}:`, ...xs.map((x, i) => `${i < open ? x.n : 'covered'}, ZK6 score ${x.score} (${measured(x)})`)); if (key) text.push(MEASURES.map(m => `${m[1]} ${m[3]}`).join(', ') + '.', SCORE_KEY, SCORE_NOTE);
    return T(` aria-label="${esc(label)}"`, rowsOf(xs.map((x, i) => tile(x, i < open, scope)), 2)) + (key ? `<p style="margin:6px 4px 4px;${font};font-size:13px;line-height:19px;color:${INK};">${MEASURES.map(m => `<b>${m[1]}</b>&nbsp;${esc(m[3])}`).join(' &middot; ')}</p><p style="margin:0 4px 12px;${font};font-size:13px;line-height:19px;color:${INK};">${SCORE_KEY} ${SCORE_NOTE}</p>` : '<div style="height:6px;line-height:6px;font-size:0;">&nbsp;</div>');
  };
  /** The scores for these six numbers, in this order, or a refusal: a score is never shown beside another number. */
  const scored = (numbers: readonly string[], xs: Scored[] | undefined, what: string): Scored[] => {
    const whole = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100;
    if (!SIX(numbers)) throw new Error(`MAIL-1 ${id}: ${what} is six numbers`);
    if (!xs || !SIX(xs) || xs.some((x, i) => x.n !== numbers[i] || ![x.score, x.b, x.p, x.c, x.d].every(whole))) throw new Error(`MAIL-1 ${id}: the scores of ${what} are required`);
    return xs;
  };
  const placeOf = (m: NonNullable<Stamped['match']>) => `${m.state} ${m.draw} · ${m.exact ? 'exact order' : 'any order'}`;
  /** Graded: a box match is a green tile, an exact-order match a gold one, each with its place. A miss is the number only, dimmed. */
  const graded = (s: Stamped) => { const bg = s.match ? (s.match.exact ? MATCH_GOLD : MATCH_GREEN) : '#14102B';
    return `<td width="33%" valign="top" style="padding:4px;">${T(` bgcolor="${bg}" style="background:${bg};border:1px solid ${s.match ? bg : '#3B3466'};border-radius:12px;"`, `<tr><td align="center" valign="middle" height="${72}" style="height:72px;padding:4px 3px;${mono};font-size:26px;line-height:32px;font-weight:700;color:${s.match ? INK : '#8F8AB0'};">${esc(s.n)}${s.match ? `<div style="${font};font-size:11px;line-height:14px;font-weight:700;color:${INK};">${esc(placeOf(s.match))}</div>` : ''}</td></tr>`)}</td>`; };
  const stampedGrid = (xs: Stamped[], label: string) => { text.push(label + ': ' + xs.map(s => (s.match ? `${s.n} (${placeOf(s.match)})` : s.n)).join(', ')); return T(` aria-label="${esc(label)}"`, rowsOf(xs.map(graded), 3)) + '<div style="height:10px;line-height:10px;font-size:0;">&nbsp;</div>'; };
  const need = <T,>(v: T | undefined, what: string): T => { if (v === undefined || v === null) throw new Error(`MAIL-1 ${id}: ${what} is required`); return v; };

  const button = tok(!hasState && d.stateFallback?.button ? d.stateFallback.button : d.button[0]);
  const buttonHtml = () => T('', `<tr><td align="center" bgcolor="${GOLD}" style="border-radius:14px;"><a class="btn" href="${esc(L(d.button[1]))}" style="display:block;padding:16px 20px;${font};font-size:17px;font-weight:700;color:${INK};text-decoration:none;">${esc(button)}</a></td></tr>`);
  const head2 = (t: string) => { text.push(t); return `<h2 style="margin:8px 0 8px;${font};font-size:18px;line-height:24px;color:${INK};">${esc(t)}</h2>`; };
  const html: string[] = [];
  const para = (t: string, extra = '') => { text.push(t); return `<p style="margin:0 0 10px;font-size:16px;line-height:23px;color:${INK};${extra}">${esc(t)}</p>`; };
  if (id === 'L1' && c.askedToHear === true) html.push(para(L1_ASKED));
  for (const b of d.blocks) {
    if (b.k === 'lead') {
      const t = need(c.today, "today's board"), xs = scored(t.numbers, c.scores?.allday, "today's board");
      // Lead mail shows ONLY the first number of an ungraded board; a fully graded day may be shown in full.
      html.push(t.graded ? board(xs, "Today's board, graded", 6) : board(xs, "Today's board, one number open", 1));
    } else if (b.k === 'today') { const t = need(c.today, "today's board"); html.push(board(scored(t.numbers, c.scores?.allday, "today's board"), "Today's All-Day board", 6)); }
    else if (b.k === 'teaser') { if (c.today) html.push(head2("Today's six") + board(scored(c.today.numbers, c.scores?.allday, "today's board"), "Today's board, one number open", 1)); }
    else if (b.k === 'covered') { const xs = c.scores?.cover; if (xs) html.push(head2("Today's 18 are waiting for you") + board(scored(xs.map(x => x.n), xs, "today's board"), "Today's All-Day board, covered", 0) + para('Midday and Evening are in the app too.')); }
    else if (b.k === 'button') { text.push(`${button}: ${L(d.button[1])}`); html.push(`<div style="padding:4px 0 10px;">${buttonHtml()}</div>` + (b.note ? (text.push(b.note), `<p style="margin:0 0 16px;${font};font-size:14px;line-height:20px;color:${INK};">${esc(b.note)}</p>`) : '')); }
    else if (b.k === 'table') {
      const cell = (t: string, o: { w: string; head?: boolean; pro?: boolean }) => `<${o.head ? 'th' : 'td'} class="cell" width="${o.w}" align="left" valign="top" style="padding:9px 6px;border-bottom:1px solid #8F8AB0;${font};font-size:${o.head ? 13 : 14}px;line-height:19px;font-weight:${o.head || o.pro ? 700 : 400};color:${INK};">${esc(t)}</${o.head ? 'th' : 'td'}>`;
      text.push(...b.rows.map(([w, g, a]) => `${w}. ${b.head[0]}: ${g}. ${b.head[1]}: ${a}.`));
      html.push(`<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 10px;border-collapse:collapse;"><tr>${cell('', { w: '28%', head: true })}${cell(b.head[0], { w: '28%', head: true })}${cell(b.head[1], { w: '44%', head: true })}</tr>${b.rows.map(([w, g, a]) => `<tr>${cell(w, { w: '28%' })}${cell(g, { w: '28%' })}${cell(a, { w: '44%', pro: true })}</tr>`).join('')}</table>`);
    }
    else if (b.k === 'yesterday') { const y = need(c.yesterday, "yesterday's stamps"); if (!SIX(y)) throw new Error(`MAIL-1 ${id}: yesterday is six numbers`); html.push(stampedGrid(y, "Yesterday's six")); }
    else if (b.k === 'midday') { const m = need(c.middayToday, "today's Midday board"); html.push(board(scored(m, c.scores?.midday, 'the Midday board'), "Today's Midday board, now open", 6, true, 'midday')); }
    else if (b.k === 'three') { const t = need(c.three, "today's three boards"); for (const [k, v, xs, at] of [['All-Day', t.allday, c.scores?.allday, 'allday'], ['Midday', t.midday, c.scores?.midday, 'midday'], ['Evening', t.evening, c.scores?.evening, 'evening']] as const) html.push(`<h3 style="margin:12px 0 6px;${font};font-size:15px;color:${INK};">${k}</h3>` + board(scored(v, xs, k), k, 6, k === 'Evening', at)); }
    else if (b.k === 'threeYesterday') { const t = need(c.threeYesterday, "yesterday's three"); for (const [k, v] of [['All-Day', t.allday], ['Midday', t.midday], ['Evening', t.evening]] as const) html.push(`<h3 style="margin:12px 0 6px;${font};font-size:15px;color:${INK};">${k}</h3>` + stampedGrid(v as Stamped[], `Yesterday's ${k}`)); }
    else if (b.k === 'p') {
      if (b.t.startsWith('§FLASH ')) { if ((c.flashLeft ?? 0) > 0) html.push(para(tok(b.t.slice(7)), 'font-weight:700;')); }
      else if (b.t.startsWith('§PROWEEK ')) { if (c.proWeekOpen === true) html.push(para(tok(b.t.slice(9)), 'font-weight:700;')); }
      else if (b.t.startsWith('§PROOPEN ')) { if (c.proOpen === true) html.push(para(tok(b.t.slice(9)))); }
      else html.push(para(tok(b.t)));
    }
    else if (b.k === 'h') html.push(head2(b.t));
    else if (b.k === 'list') { const items = b.items.map(tok); text.push(...items); html.push(`<ul style="margin:0 0 10px;padding-left:20px;${font};font-size:16px;line-height:24px;color:${INK};">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`); }
    else if (b.k === 'result') { if (mid) html.push(para(`${hasState ? c.state!.trim() : mid.code} midday, ${WEEKDAY(mid.date)}, ${MONDAY(mid.date)}: ${mid.number}`, 'font-weight:700;')); }
    else if (b.k === 'did') html.push(para(didLine(need(c.did, 'what the member did this week')) ?? (() => { throw new Error(`MAIL-1 ${id}: the member did nothing this week, so there is no mail`); })(), 'font-weight:700;'));
    else if (b.k === 'drawn') { const x = need(c.drawn, 'the draw'); html.push(para(`${x.n}: drawn ${x.as === x.n ? 'in this order' : `as ${x.as}, any order`}.`, 'font-weight:700;') + para(`${x.state} ${x.draw}, ${WEEKDAY(x.date)}, ${MONDAY(x.date)}.`)); }
    else if (b.k === 'paused') { if ((c.paused ?? 0) > 0) html.push(para(tok('You have {paused} tracked numbers paused. Pro turns them back on.'), 'font-weight:700;')); }
    else if (b.k === 'steps') {
      const done = need(c.stepsDone, 'the steps done'); if (done < 2 || done > 5) throw new Error(`MAIL-1 ${id}: steps done is 2 to 5 (1 and 2 are done on arrival)`);
      const open: [string, Door][] = ([['Track a number', 'track'], ['Add your states', 'states'], ['Open a covered board', 'app']] as [string, Door][]).slice(done - 2);
      text.push(`${done} of 5 done`, ...open.map(([l, dd]) => `${l}: ${L(dd)}`));
      html.push(`<p style="margin:0 0 6px;${font};font-size:16px;font-weight:700;color:${INK};">${done} of 5 done</p><ul style="margin:0 0 10px;padding-left:20px;${font};font-size:16px;line-height:26px;">${open.map(([l, dd]) => `<li><a href="${esc(L(dd))}" style="color:${LINK};font-weight:700;">${esc(l)}</a></li>`).join('')}</ul>`);
    }
    else if (b.k === 'week') {
      const w = need(c.week, 'the week rows'); if (w.length !== 7) throw new Error(`MAIL-1 ${id}: the week is seven days`);
      const rows = w.map(r => `${WEEKDAY(r.day).slice(0, 3)} ${MONDAY(r.day)}: ${r.boards} boards. ${r.matches.map(m => `${m.n}, ${m.state} ${m.draw}, ${m.exact ? 'exact order' : 'any order'}`).join('; ')}`.trim());
      text.push(...rows);
      html.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${font};font-size:15px;line-height:21px;color:${INK};">${rows.map(r => `<tr><td class="cell" style="padding:6px 0;border-bottom:1px solid #8F8AB0;color:${INK};">${esc(r)}</td></tr>`).join('')}</table>`);
    }
    else if (b.k === 'theirs') {
      const lines = [
        (c.theirDrawn ?? []).length ? `Your tracked numbers drawn this week: ${(c.theirDrawn ?? []).join(', ')}.` : 'None of your tracked numbers was drawn this week.',
        (c.statesFollowed ?? []).length ? `States you follow: ${(c.statesFollowed ?? []).join(', ')}.` : null,
      ].filter(Boolean) as string[];
      html.push(`<h2 style="margin:16px 0 8px;${font};font-size:18px;color:${INK};">Your week</h2>` + lines.map(l => para(l)).join(''));
    }
  }

  const second = d.second ? tok(d.second[0]) : null;
  const social = (d.group === 'P' || d.group === 'W' ? accountsFor(true) : publicAccounts()).filter(a => d.group !== 'R' || a.url !== FREE_GROUP_URL).map(a => `<a href="${esc(mailLink(a.url, id))}" style="color:${LINK};font-weight:600;white-space:nowrap;">${esc(a.name)}</a>`).join(' &middot; ');
  // L1-CONSENT-2: the way out stands at the top right of the band as well as in the foot. On the dark band in both modes, so its own colour.
  const bandLink = (u: string, t: string) => `<a href="${esc(mailLink(u, id))}" style="display:inline-block;padding:6px 0;${font};font-size:13px;line-height:18px;color:#E6E3FF;text-decoration:underline;white-space:nowrap;">${t}</a>`;
  const bandLinks = `<td align="right" valign="middle" style="${font};">${bandLink(c.urls.unsubscribe, 'Unsubscribe')}<br>${bandLink(c.urls.settings, 'Email settings')}</td>`;
  const doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(subject)}</title>
<style>body{-webkit-text-size-adjust:100%;text-size-adjust:100%}@media (prefers-color-scheme: dark){.paper{background:#0F0D24 !important}.ink,.ink p,.ink li,.ink h2,.ink h3,.ink .cell{color:#ECEAF8 !important}.small,.small p{color:#B9B5D6 !important}.ink a,.small a{color:#C4B5FD !important}.ink a.btn{color:${INK} !important}.door2{border-color:#ECEAF8 !important}.door2 a{color:#ECEAF8 !important}}</style></head>
<body class="paper" style="margin:0;padding:0;background:${PAPER};">
<div style="${HIDE}">${esc(preheader)}</div>
<div aria-hidden="true" style="${HIDE}">${PREVIEW_PAD}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="paper" style="background:${PAPER};"><tr><td align="center" style="padding:0 12px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="background:${NIGHT};border-radius:0 0 16px 16px;padding:16px 20px;${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="${font};font-size:18px;font-weight:800;color:#FFFFFF;"><span style="color:${GOLD};">&#9889;</span> HitMaster <span style="color:#2BFFD0;">ZK6</span></td>
${id === 'L1' ? bandLinks : `<td align="right" width="44"><img src="${esc(c.urls.anchor)}" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px;"></td>`}
</tr></table></td></tr>
<tr><td class="ink" style="padding:20px 4px 4px;${font};color:${INK};">
<h1 style="margin:0 0 12px;font-size:24px;line-height:30px;">${esc(d.h1 ?? subject)}</h1>
${html.join('\n')}
</td></tr>
<tr><td style="padding:14px 4px 0;">${buttonHtml()}
${(d.after ?? []).map(t => `<p class="ink" style="margin:14px 0 0;${font};font-size:15px;line-height:22px;color:${INK};">${esc(t)}</p>`).join('')}${second ? `<p class="ink" style="margin:12px 0 0;text-align:center;${font};font-size:15px;"><a href="${esc(L(d.second![1]))}" style="color:${LINK};font-weight:700;">${esc(second)}</a></p>` : ''}</td></tr>
<tr><td class="small" style="padding:24px 4px 0;${font};font-size:13px;line-height:19px;color:${SMALL};">
<p style="margin:0 0 10px;">${esc(MAIL_STANDING_LINE)}</p>
<p style="margin:0 0 10px;">${social}</p>
<p style="margin:0 0 10px;"><a href="${esc(mailLink(c.urls.unsubscribe, id))}" style="color:${LINK};">Unsubscribe</a> &middot; <a href="${esc(mailLink(c.urls.settings, id))}" style="color:${LINK};">Email settings</a>${d.group === 'R' || id === 'P1' ? '' : ' (daily, weekly or stop)'}</p>
<p style="margin:0 0 10px;">HitMaster ZK6 · ${esc(c.postalAddress.trim())} · ${esc(SEARCH_SITE_HOST)}</p>
<p style="margin:0;">${esc(MAIL_ADULT_LINE)}</p>
</td></tr>
</table></td></tr></table>
</body></html>
`;
  const plain = layText([preheader, '', ...(d.h1 ? [d.h1] : []), ...text, '', `${button}: ${L(d.button[1])}`, ...(second ? [`${second}: ${L(d.second![1])}`] : []), ...(d.after ?? []), '',
    MAIL_STANDING_LINE, `Unsubscribe: ${mailLink(c.urls.unsubscribe, id)}`, `Email settings: ${mailLink(c.urls.settings, id)}`, `HitMaster ZK6 · ${c.postalAddress.trim()}`, MAIL_ADULT_LINE]);
  for (const no of MAIL_BANNED) if (no.test(`${subject}\n${preheader}\n${plain}`) || no.test(doc)) throw new Error(`MAIL-1 ${id}: a banned line (${no.source})`);
  return { id, group: d.group, subject, preheader, html: doc, text: plain };
}
