/**
 * MKT-108 M2 — every word on the web-only sign-in and Account pages.
 * FINAL COPY, Ledger ruling 2026-12-14 (R-4 vocabulary). "No other text on these
 * pages. No price and no Pro line until M3." Do not add or reword a line here
 * without a ruling. The two lines under `unruled` have no ruled wording yet.
 */
// The address is spelled in constants/searchSite.ts only (MKT-107 R1 lint). These pages are never Meta-bound.
import { SLOW_MAIL_LINE } from './slowMail';
import { MEMBER_HELP_EMAIL } from './searchSite';

export const MEMBER_COPY = {
  // AUTH-ID-1 (Ledger 2026-12-17 11:20 AM): every way-in screen says what it is for. Ledger's table, word for word, unless marked.
  since: 'On the record since Apr 9, 2026',
  tagNew: 'New account',
  tagSignIn: 'Sign in',
  // SIGN IN
  signInTitle: 'Welcome back. Sign in to HitMaster.',
  signInSub: 'Enter your email. We send you a sign-in link and a code. No password.',
  emailLabel: 'Email address',
  sendButton: 'Email me a sign-in link',
  finePrint: '18 and over. We email you only to sign you in and about your own orders.',
  badAddress: "That doesn't look like an email address. Check it and try again.",
  tooMany: "We can't send another link right now. Check your inbox for one already sent, or try again in an hour.",
  /** LAUNCH-1 2c (Ledger 2026-12-15 11:57 PM), word for word: the provider's 300 a day are used up. */
  dayFull: "Today's sign-in links are all sent. Yours will work tomorrow morning.",
  sendFailed: "We couldn't send the link. Try again in a minute.",
  // CREATE ACCOUNT (the same form; the link makes the account on first use)
  createTitle: 'Create your free HitMaster account',
  createSub: "Today's six, every state's results, and your own record. We email you a sign-in link. No password.",
  /** The canonical line. The daily mail's foot (lib/mail1.ts) carries it. */
  canonical: 'Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record.',
  createButton: 'Create my free account',
  /** Only while the operator's offer window is open (public.pro_week_window, asked after the page is drawn). */
  weekButton: 'Get 7 days of Pro free',
  weekLine: 'No card. Ends by itself after 7 days.',
  haveAccountLead: 'Already have an account?',
  haveAccount: 'Sign in',
  newHereLead: 'New here?',
  newHere: 'Create a free account',
  // LINK SENT
  createSentTitle: 'Check your email to finish your account',
  sentTitle: 'Check your email to sign in',
  sentBody: 'We sent a link to {email}. Open it on this phone or computer.',
  /** LEDGER CHECK: the ruled lines leave no place for the link's life and the spam folder; both stay here, under the code. */
  /** SESSION-1, Ledger's words: a sign-in made inside Facebook's own browser is not seen by Safari or Chrome. */
  sentTip: 'Tip: open this in Safari or Chrome to stay signed in.',
  /** SESSION-1. LEDGER CHECK (words): shown once, when the session ended and nobody tapped Sign out here. */
  ended: 'You were signed out on this browser. Sign in again to go on. Your account and your records are kept.',
  // MAIL-DELAY-1 (Ledger 12/17 11:05 PM): no time is named. The link's life is the operator's setting in the sign-in service, and these words must not go stale when he changes it.
  sentHelp: "Didn't get it? Check your spam folder. The link works once.",
  slowMail: SLOW_MAIL_LINE,
  sendAgain: 'Send it again',
  wrongAddress: 'Wrong address?',
  differentEmail: 'Change it',
  // LINK EXPIRED OR USED
  // Screen 8, Ledger's words.
  expiredTitle: 'This sign-in link has been used or has expired',
  expired: 'Ask for a new one. It takes a few seconds.',
  /** MAIL-DELAY-1: shown when this browser asked for the link, so one tap sends a new one with no retyping. LEDGER CHECK (words). */
  expiredTo: 'We will send it to {email}.',
  newLink: 'Email me a new link',
  // CONSOLE-2 (Ledger 12/17 12:55 PM): what a blocked member sees. The second part is the link to our help address.
  closed: 'This account is closed.',
  closedHelp: 'Contact support.',
  /** LEDGER CHECK: the way on for someone with another address. */
  closedOther: 'Sign in with a different email',
  // ORDER 8c, scanner fix (Ledger 12/16 11:57 PM): the email's button lands on a page that waits for a tap; the email also carries the code.
  tapTitle: 'Tap to sign in',
  tapButton: 'Sign me in',
  codeLabel: 'Sign-in code',
  /** LEDGER CHECK: no ruled words for a code that is not accepted; this one says what to do. */
  codeWrong: "That code didn't work. Check it, or send a new link.",
  /** LEDGER CHECK: a network failure on the tap; nothing was spent. */
  tapFailed: "We couldn't reach the server. Tap again.",
  /** LEDGER CHECK: the service's limit on tries (429). */
  tooManyTries: 'Too many tries. Wait a few minutes, then try again.',
  // PICK YOUR STATE (first login)
  pickTitle: 'Pick your state',
  pickSub: "We'll show you this state first. You can change it any time.",
  save: 'Save my state',
  /** BUG-194. LEDGER CHECK: what Save says when no state is chosen (it used to say nothing). */
  pickFirst: 'Choose your state first.',
  // ACCOUNT
  accountTitle: 'Your account',
  free: "You're on Free. You get the All-Day board every morning.",
  stateLine: 'Your state: {State} {Game}',
  change: 'Change',
  signOut: 'Sign out',
  signedOut: "You're signed out.",
  // ACCOUNT, Pro lines by source (Ledger ruling 2026-12-14; replaces 6.8's single Pro and Ended lines).
  // Never a date for Facebook.
  proFacebook: "You're on Pro through your Facebook subscription.",
  proDated: "You're on Pro through {date}.", // pass, or by hand
  endedFacebook: 'Your Pro access through Facebook has ended. You\'re on Free. Still subscribed? Tap "I subscribed on Facebook" again.',
  endedDated: "Your Pro pass ended {date}. You're on Free.",
  revoked: "You're on Free.",
  // 6.8 "5 days" line: OFF until passes are on sale (M4; ruled).
  ending: 'Your pass ends {date}. Add days now and you lose none.',
  // FACEBOOK CLAIM (work order 6.7; second After line added by ruling 2026-12-14, same for everyone)
  claimButton: 'I subscribed on Facebook',
  claimAfter: "Thanks. If the email on this account matches your Facebook subscription, Pro turns on right away. If it doesn't, we check by hand, usually within a day.",
  claimAfter2: `Subscribed with a different email? Write to ${MEMBER_HELP_EMAIL} from that address.`,
  // LAUNCH-1 6c, the page the Pro room's claim link opens. DRAFTS for Ledger.
  claimPage: {
    title: 'Connect your Pro',
    line: 'Type your name as it shows on Facebook. We match it to your Pro subscription.',
    field: 'Your Facebook name',
    send: 'Send',
    sent: 'Thanks. We match it by hand, usually within a day. Pro turns on in this account when it is done.',
    on: 'Pro is on in this account. There is nothing else to do.',
    old: 'This link is no longer in use. Open the newest one in the Pro room.',
    name: 'Type your full Facebook name.',
    open: 'Open the app',
  },
  // NOT RULED: shown only when the member's own row cannot be read or saved, or the claim cannot be sent.
  unruled: {
    claimFailed: 'We could not send that. Try again.',
    loadFailed: 'We could not load your account. Try again.',
    saveFailed: 'We could not save that. Try again.',
  },
} as const;
